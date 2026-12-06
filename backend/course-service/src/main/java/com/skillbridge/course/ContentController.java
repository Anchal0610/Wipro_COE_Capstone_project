package com.skillbridge.course;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@RestController
class ContentController {
    private final JdbcClient db;
    private final Courses courses;
    private final RestClient enrollments;

    ContentController(JdbcClient db, Courses courses, @Value("${ENROLLMENT_SERVICE_URL:http://${ENROLLMENT_SERVICE_HOST:localhost}:8083}") String url) {
        this.db = db;
        this.courses = courses;
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build());
        factory.setReadTimeout(Duration.ofSeconds(4));
        enrollments = RestClient.builder().baseUrl(url).requestFactory(factory).build();
    }

    record Access(boolean enrolled) {}
    record ModuleInput(@NotBlank @Size(max=160) String title, @Min(1) int position) {}
    record LessonInput(@NotBlank @Size(max=160) String title, @NotBlank @Pattern(regexp="TEXT|VIDEO|PDF|RESOURCE") String type,
                       @NotBlank @Size(max=20000) String content, @Min(1) int position) {}
    record Module(long id, String title, int position, List<Lesson> lessons) {}
    record Lesson(long id, String title, String type, String content, int position) {}

    @GetMapping("/api/courses/{courseId}/modules")
    List<Module> content(@PathVariable long courseId, @AuthenticationPrincipal Jwt jwt) {
        requireCourseAccess(courseId, jwt);
        return db.sql("SELECT id,title,position FROM course_modules WHERE course_id=:id ORDER BY position,id")
            .param("id", courseId).query((row, index) -> {
                long id = row.getLong("id");
                return new Module(id, row.getString("title"), row.getInt("position"),
                    db.sql("SELECT id,title,type,content,position FROM lessons WHERE module_id=:id ORDER BY position,id")
                        .param("id", id).query(Lesson.class).list());
            }).list();
    }

    @GetMapping("/internal/courses/{courseId}/learning")
    Course.View learningCourse(@PathVariable long courseId, @AuthenticationPrincipal Jwt jwt) {
        requireCourseAccess(courseId, jwt);
        return courses.findById(courseId).orElseThrow(CatalogController::missing).view();
    }

    void requireCourseAccess(long courseId, Jwt jwt) {
        ensureCourse(courseId);
        if (!CatalogController.admin(jwt)) {
            Access access;
            try {
                access = enrollments.get().uri("/api/enrollments/access/{id}", courseId)
                    .headers(headers -> headers.setBearerAuth(jwt.getTokenValue())).retrieve().body(Access.class);
            } catch (RestClientException unavailable) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Could not verify enrollment");
            }
            if (access == null || !access.enrolled()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    @PostMapping("/api/courses/{courseId}/modules")
    @ResponseStatus(HttpStatus.CREATED)
    Module addModule(@PathVariable long courseId, @Valid @RequestBody ModuleInput input, @AuthenticationPrincipal Jwt jwt) {
        CatalogController.requireAdmin(jwt);
        ensureCourse(courseId);
        long id = db.sql("INSERT INTO course_modules(course_id,title,position) VALUES (:course,:title,:position) RETURNING id")
            .param("course", courseId).param("title", input.title()).param("position", input.position()).query(Long.class).single();
        return new Module(id, input.title(), input.position(), List.of());
    }

    @PutMapping("/api/modules/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void updateModule(@PathVariable long id, @Valid @RequestBody ModuleInput input, @AuthenticationPrincipal Jwt jwt) {
        CatalogController.requireAdmin(jwt);
        changed(db.sql("UPDATE course_modules SET title=:title,position=:position WHERE id=:id").param("id", id)
            .param("title", input.title()).param("position", input.position()).update());
    }

    @DeleteMapping("/api/modules/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteModule(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        CatalogController.requireAdmin(jwt);
        changed(db.sql("DELETE FROM course_modules WHERE id=:id").param("id", id).update());
    }

    @PostMapping("/api/modules/{id}/lessons")
    @ResponseStatus(HttpStatus.CREATED)
    Lesson addLesson(@PathVariable long id, @Valid @RequestBody LessonInput input, @AuthenticationPrincipal Jwt jwt) {
        CatalogController.requireAdmin(jwt);
        long lessonId = db.sql("""
            INSERT INTO lessons(module_id,title,type,content,position)
            SELECT id,:title,:type,:content,:position FROM course_modules WHERE id=:id RETURNING id
            """).param("id", id).param("title", input.title()).param("type", input.type()).param("content", input.content())
            .param("position", input.position()).query(Long.class).optional().orElseThrow(CatalogController::missing);
        return new Lesson(lessonId, input.title(), input.type(), input.content(), input.position());
    }

    @PutMapping("/api/lessons/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void updateLesson(@PathVariable long id, @Valid @RequestBody LessonInput input, @AuthenticationPrincipal Jwt jwt) {
        CatalogController.requireAdmin(jwt);
        changed(db.sql("UPDATE lessons SET title=:title,type=:type,content=:content,position=:position WHERE id=:id")
            .param("id", id).param("title", input.title()).param("type", input.type()).param("content", input.content())
            .param("position", input.position()).update());
    }

    @DeleteMapping("/api/lessons/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteLesson(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        CatalogController.requireAdmin(jwt);
        changed(db.sql("DELETE FROM lessons WHERE id=:id").param("id", id).update());
    }

    private void ensureCourse(long id) {
        if (!courses.existsById(id)) throw CatalogController.missing();
    }

    private static void changed(int rows) {
        if (rows == 0) throw CatalogController.missing();
    }
}
