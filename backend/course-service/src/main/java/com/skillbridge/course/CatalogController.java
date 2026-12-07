package com.skillbridge.course;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class CatalogController {
    private final Courses courses;
    private final JdbcClient db;
    private final DemoCatalog demoCatalog;

    CatalogController(Courses courses, JdbcClient db, DemoCatalog demoCatalog) {
        this.courses = courses;
        this.db = db;
        this.demoCatalog = demoCatalog;
    }

    record CourseInput(@NotBlank @Size(max=200) String title, @NotBlank @Size(max=280) String shortDescription,
        @NotBlank @Size(max=12000) String description, @Positive Long categoryId, @Positive Long prerequisiteId,
        @NotBlank @Size(max=120) String instructorName,
        @NotBlank @Pattern(regexp="BEGINNER|INTERMEDIATE|ADVANCED") String difficulty,
        @Min(1) @Max(30000) int duration, @Min(1) @Max(100000) int capacity,
        @Size(max=500) @Pattern(regexp="^$|^(https?://.+|/[^/].*)$", message="Thumbnail URL must start with / or http(s)://") String thumbnailUrl) {}
    record Category(long id, String name) {}
    record CategoryInput(@NotBlank @Size(max=100) String name) {}

    @GetMapping({"/api/courses", "/api/courses/search"})
    Page<Course.View> catalog(@RequestParam(defaultValue="") @Size(max=120) String q,
        @RequestParam(required=false) Long categoryId, @RequestParam(required=false) String difficulty,
        @RequestParam(required=false) @Positive Integer maxDuration,
        @RequestParam(required=false) @DecimalMin("0") @DecimalMax("5") Double minRating,
        @RequestParam(defaultValue="newest") String sort, @RequestParam(defaultValue="0") @Min(0) int page,
        @RequestParam(defaultValue="12") @Min(1) @Max(50) int size,
        @RequestParam(defaultValue="false") boolean manage,
        @RequestParam(required=false) @Pattern(regexp="DRAFT|PUBLISHED|ARCHIVED") String status,
        @AuthenticationPrincipal Jwt jwt) {
        if (manage) requireAdmin(jwt);
        Specification<Course> filters = (root, query, cb) ->
            manage ? cb.conjunction() : cb.equal(root.get("status"), "PUBLISHED");
        if (manage && status != null) filters = filters.and((root, query, cb) -> cb.equal(root.get("status"), status));
        if (categoryId != null) filters = filters.and((root, query, cb) -> cb.equal(root.get("categoryId"), categoryId));
        if (difficulty != null) filters = filters.and((root, query, cb) -> cb.equal(root.get("difficulty"), difficulty));
        if (maxDuration != null) filters = filters.and((root, query, cb) -> cb.le(root.get("duration"), maxDuration));
        if (minRating != null) filters = filters.and((root, query, cb) -> cb.ge(root.get("rating"), minRating));
        if (!q.isBlank()) {
            String term = "%" + q.strip().toLowerCase(Locale.ROOT).replace("\\", "\\\\")
                .replace("%", "\\%").replace("_", "\\_") + "%";
            filters = filters.and((root, query, cb) -> cb.or(
                cb.like(cb.lower(root.get("title")), term, '\\'),
                cb.like(cb.lower(root.get("shortDescription")), term, '\\')));
        }
        Sort order = switch (sort) {
            case "title" -> Sort.by("title");
            case "shortest" -> Sort.by("duration");
            case "rating" -> Sort.by(Sort.Direction.DESC, "rating");
            case "newest" -> Sort.unsorted();
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown sort order");
        };
        return courses.findAll(filters, PageRequest.of(page, size, order.and(Sort.by(Sort.Direction.DESC, "id")))).map(Course::view);
    }

    @GetMapping("/api/courses/{id}")
    Course.View course(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        var course = find(id);
        if (!"PUBLISHED".equals(course.status) && !admin(jwt)) throw missing();
        return course.view();
    }

    @PostMapping("/api/courses/seed-demo")
    DemoCatalog.Result seedDemo(@AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        return demoCatalog.seed(Long.parseLong(jwt.getSubject()), false);
    }

    @PostMapping("/api/courses")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Course.View create(@Valid @RequestBody CourseInput input, @AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        var course = new Course();
        course.status = "DRAFT";
        course.createdAt = Instant.now();
        course.createdBy = Long.parseLong(jwt.getSubject());
        apply(course, input);
        return courses.save(course).view();
    }

    @PutMapping("/api/courses/{id}")
    @Transactional
    Course.View update(@PathVariable long id, @Valid @RequestBody CourseInput input, @AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        var course = find(id);
        apply(course, input);
        return course.view();
    }

    @PatchMapping("/api/courses/{id}/publish")
    @Transactional
    Course.View publish(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        var course = find(id);
        course.status = "PUBLISHED";
        if (course.publishedAt == null) course.publishedAt = Instant.now();
        course.updatedAt = Instant.now();
        return course.view();
    }

    @PatchMapping("/api/courses/{id}/archive")
    @Transactional
    Course.View archive(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        var course = find(id);
        course.status = "ARCHIVED";
        course.updatedAt = Instant.now();
        return course.view();
    }

    @DeleteMapping("/api/courses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void delete(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        lockPrerequisiteGraph();
        var course = find(id);
        if (course.publishedAt != null) throw new ResponseStatusException(HttpStatus.CONFLICT, "Archive previously published courses");
        boolean referenced = db.sql("SELECT EXISTS (SELECT 1 FROM courses WHERE prerequisite_id=:id)")
            .param("id", id).query(Boolean.class).single();
        if (referenced) throw new ResponseStatusException(HttpStatus.CONFLICT, "Remove this course from other courses' prerequisites before deleting it");
        courses.delete(course);
    }

    @GetMapping("/api/categories")
    List<Category> categories() {
        return db.sql("SELECT id, name FROM categories ORDER BY name").query(Category.class).list();
    }

    @PostMapping("/api/categories")
    @ResponseStatus(HttpStatus.CREATED)
    Category createCategory(@Valid @RequestBody CategoryInput input, @AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        return db.sql("INSERT INTO categories(name) VALUES (:name) RETURNING id, name")
            .param("name", input.name().strip()).query(Category.class).single();
    }

    @PutMapping("/api/categories/{id}")
    Category updateCategory(@PathVariable long id, @Valid @RequestBody CategoryInput input, @AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        return db.sql("UPDATE categories SET name=:name WHERE id=:id RETURNING id, name")
            .param("name", input.name().strip()).param("id", id).query(Category.class).optional().orElseThrow(CatalogController::missing);
    }

    @DeleteMapping("/api/categories/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteCategory(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        requireAdmin(jwt);
        if (db.sql("DELETE FROM categories WHERE id=:id").param("id", id).update() == 0) throw missing();
    }

    private Course find(long id) {
        return courses.findById(id).orElseThrow(CatalogController::missing);
    }

    private void lockPrerequisiteGraph() {
        db.sql("SELECT pg_advisory_xact_lock(173433991)").query((row, index) -> true).single();
    }

    private void apply(Course course, CourseInput input) {
        if (input.categoryId() != null && db.sql("SELECT id FROM categories WHERE id=:id")
            .param("id", input.categoryId()).query(Long.class).optional().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Category does not exist");
        }
        if (input.prerequisiteId() != null) {
            lockPrerequisiteGraph();
            if (course.id != null && db.sql("""
                WITH RECURSIVE prerequisites(id, prerequisite_id) AS (
                   SELECT id,prerequisite_id FROM courses WHERE id=:prerequisite
                   UNION
                   SELECT c.id,c.prerequisite_id FROM courses c JOIN prerequisites p ON c.id=p.prerequisite_id
                ) SELECT EXISTS (SELECT 1 FROM prerequisites WHERE id=:course)
                """).param("prerequisite", input.prerequisiteId()).param("course", course.id).query(Boolean.class).single()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Course prerequisites cannot form a cycle");
            }
            if (!courses.existsById(input.prerequisiteId())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Prerequisite does not exist");
        }
        course.prerequisiteId = input.prerequisiteId();
        course.title = input.title().strip();
        course.shortDescription = input.shortDescription().strip();
        course.description = input.description().strip();
        course.categoryId = input.categoryId();
        course.instructorName = input.instructorName().strip();
        course.difficulty = input.difficulty();
        course.duration = input.duration();
        course.capacity = input.capacity();
        course.thumbnailUrl = input.thumbnailUrl() == null || input.thumbnailUrl().isBlank() ? null : input.thumbnailUrl().strip();
        course.updatedAt = Instant.now();
    }

    static boolean admin(Jwt jwt) {
        return jwt != null && "ADMIN".equals(jwt.getClaimAsString("role"));
    }

    static void requireAdmin(Jwt jwt) {
        if (!admin(jwt)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
