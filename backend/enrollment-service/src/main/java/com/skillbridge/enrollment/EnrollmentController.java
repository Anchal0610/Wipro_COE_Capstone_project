package com.skillbridge.enrollment;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class EnrollmentController {
    private static final String COLUMNS = "id,user_id,course_id,status,progress,enrolled_at,completed_at";
    private final JdbcClient db;
    private final EnrollmentRepository enrollments;
    private final CourseClient courses;
    private final Certificates certificates;
    private final Notifications notifications;

    EnrollmentController(JdbcClient db, EnrollmentRepository enrollments, CourseClient courses,
                         Certificates certificates, Notifications notifications) {
        this.db = db;
        this.enrollments = enrollments;
        this.courses = courses;
        this.certificates = certificates;
        this.notifications = notifications;
    }

    record Enroll(@NotNull @Positive Long courseId) {}
    record Enrollment(long id, long userId, long courseId, String status, int progress,
                      OffsetDateTime enrolledAt, OffsetDateTime completedAt) {}
    record Progress(Enrollment enrollment, List<Long> completedLessons) {}

    @PostMapping("/api/enrollments")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Enrollment enroll(@Valid @RequestBody Enroll input, @AuthenticationPrincipal Jwt jwt) {
        if (!"EMPLOYEE".equals(jwt.getClaimAsString("role"))) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        long courseId = input.courseId();
        long user = user(jwt);
        var course = courses.course(courseId, jwt);
        if (!"PUBLISHED".equals(course.status())) throw conflict("Course is unavailable");
        if (course.prerequisiteId() != null && db.sql("""
            SELECT id FROM enrollments WHERE user_id=:user AND course_id=:course AND status='COMPLETED'
            """).params(Map.of("user", user, "course", course.prerequisiteId())).query(Long.class).optional().isEmpty()) {
            throw conflict("Complete the prerequisite course before enrolling");
        }
        db.sql("SELECT pg_advisory_xact_lock(:course)").param("course", courseId)
            .query((row, index) -> true).single();
        var existing = db.sql("SELECT " + COLUMNS + " FROM enrollments WHERE user_id=:user AND course_id=:course")
            .params(Map.of("user", user, "course", courseId)).query(Enrollment.class).optional();
        if (existing.isPresent() && !"CANCELLED".equals(existing.get().status())) throw conflict("Already enrolled");
        long seats = db.sql("SELECT count(*) FROM enrollments WHERE course_id=:course AND status <> 'CANCELLED'")
            .param("course", courseId).query(Long.class).single();
        if (seats >= course.capacity()) throw conflict("Course is full");
        var enrollment = db.sql("""
            INSERT INTO enrollments(user_id,course_id) VALUES (:user,:course)
            ON CONFLICT (user_id,course_id) DO UPDATE SET status='ENROLLED',progress=0,enrolled_at=clock_timestamp(),
                started_at=NULL,completed_at=NULL,updated_at=now()
            RETURNING
            """ + COLUMNS).params(Map.of("user", user, "course", courseId)).query(Enrollment.class).single();
        notifications.enqueue(user, "enrollment:created", "You enrolled in " + course.title());
        return enrollment;
    }

    @GetMapping("/api/enrollments/access/{course}")
    Map<String, Boolean> access(@PathVariable long course, @AuthenticationPrincipal Jwt jwt) {
        boolean enrolled = db.sql("SELECT id FROM enrollments WHERE user_id=:user AND course_id=:course AND status <> 'CANCELLED'")
            .params(Map.of("user", user(jwt), "course", course)).query(Long.class).optional().isPresent();
        return Map.of("enrolled", enrolled);
    }

    @GetMapping("/api/enrollments/me")
    List<Enrollment> mine(@AuthenticationPrincipal Jwt jwt) {
        return enrollments.findTop100ByUserIdOrderByEnrolledAtDescIdDesc(user(jwt)).stream()
            .map(EnrollmentRow::toResponse).toList();
    }

    @GetMapping("/api/enrollments")
    List<Enrollment> all(@RequestParam(defaultValue="0") @Min(0) int page, @AuthenticationPrincipal Jwt jwt) {
        if (!admin(jwt)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        return db.sql("SELECT " + COLUMNS + " FROM enrollments ORDER BY id DESC LIMIT 30 OFFSET :offset")
            .param("offset", page * 30L).query(Enrollment.class).list();
    }

    record SeedUser(long id, String name) {}
    record SeedRequest(List<SeedUser> users) {}
    record SeedEnrollmentsResult(int enrollmentsCreated, int certificatesCreated) {}

    @PostMapping("/api/enrollments/seed")
    @Transactional
    SeedEnrollmentsResult seed(@RequestBody(required = false) SeedRequest input, @AuthenticationPrincipal Jwt jwt) {
        if (!admin(jwt)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var catalog = courses.publishedCourses(jwt);
        if (catalog.isEmpty()) return new SeedEnrollmentsResult(0, 0);

        List<SeedUser> targets = (input == null || input.users() == null || input.users().isEmpty())
            ? List.of(new SeedUser(user(jwt), "SkillBridge Admin"))
            : input.users();

        int enrollmentsCreated = 0;
        int certificatesCreated = 0;
        int limitUsers = Math.min(targets.size(), 6);
        int poolSize = Math.min(catalog.size(), 8);

        for (int u = 0; u < limitUsers; u++) {
            SeedUser target = targets.get(u);
            for (int k = 0; k < Math.min(3, poolSize); k++) {
                var course = catalog.get((u + k) % poolSize);
                var existing = db.sql("SELECT " + COLUMNS + " FROM enrollments WHERE user_id=:user AND course_id=:course")
                    .params(Map.of("user", target.id(), "course", course.id()))
                    .query(Enrollment.class).optional();
                if (existing.isPresent()) continue;

                String status = k == 0 ? "COMPLETED" : (k == 1 ? "IN_PROGRESS" : "ENROLLED");
                int progress = k == 0 ? 100 : (k == 1 ? 50 : 0);

                var created = db.sql("""
                    INSERT INTO enrollments(user_id, course_id, status, progress, enrolled_at, started_at, completed_at)
                    VALUES (:user, :course, :status, :progress, now() - interval '5 days',
                        CASE WHEN :progress > 0 THEN now() - interval '4 days' ELSE NULL END,
                        CASE WHEN :status = 'COMPLETED' THEN now() - interval '1 day' ELSE NULL END)
                    RETURNING
                    """ + COLUMNS)
                    .params(Map.of("user", target.id(), "course", course.id(), "status", status, "progress", progress))
                    .query(Enrollment.class).single();
                enrollmentsCreated++;

                if (progress > 0) {
                    var lessonIds = courses.orderedLessonIds(course.id(), jwt);
                    int countToMark = k == 0 ? lessonIds.size() : Math.max(1, lessonIds.size() / 2);
                    for (int i = 0; i < Math.min(countToMark, lessonIds.size()); i++) {
                        db.sql("""
                            INSERT INTO lesson_progress(enrollment_id, lesson_id, completed_at)
                            VALUES (:enrollment, :lesson, now() - interval '2 days')
                            ON CONFLICT (enrollment_id, lesson_id) DO NOTHING
                            """)
                            .params(Map.of("enrollment", created.id(), "lesson", lessonIds.get(i)))
                            .update();
                    }
                }

                if ("COMPLETED".equals(status)) {
                    boolean hasCert = db.sql("SELECT EXISTS (SELECT 1 FROM certificates WHERE enrollment_id = :id)")
                        .param("id", created.id()).query(Boolean.class).single();
                    if (!hasCert) {
                        String instructor = course.instructorName() != null && !course.instructorName().isBlank()
                            ? course.instructorName() : "SkillBridge Learning Team";
                        String employeeName = target.name() != null && !target.name().isBlank()
                            ? target.name() : "SkillBridge Learner";
                        db.sql("""
                            INSERT INTO certificates(id, enrollment_id, user_id, employee_name, course_title, instructor_name, issued_at)
                            VALUES (:id, :enrollment, :user, :employee, :courseTitle, :instructor, now() - interval '1 day')
                            """)
                            .params(Map.of(
                                "id", java.util.UUID.randomUUID(),
                                "enrollment", created.id(),
                                "user", target.id(),
                                "employee", employeeName,
                                "courseTitle", course.title(),
                                "instructor", instructor
                            ))
                            .update();
                        certificatesCreated++;
                    }
                }
            }
        }
        return new SeedEnrollmentsResult(enrollmentsCreated, certificatesCreated);
    }

    record Counts(long enrolled, long inProgress, long completed, long cancelled) {}

    @GetMapping("/api/enrollments/summary")
    Counts summary(@AuthenticationPrincipal Jwt jwt) {
        if (!admin(jwt)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        return db.sql("""
            SELECT count(*) FILTER (WHERE status='ENROLLED') AS enrolled,
                   count(*) FILTER (WHERE status='IN_PROGRESS') AS in_progress,
                   count(*) FILTER (WHERE status='COMPLETED') AS completed,
                   count(*) FILTER (WHERE status='CANCELLED') AS cancelled
            FROM enrollments
            """).query(Counts.class).single();
    }

    @GetMapping("/api/enrollments/{id}")
    Enrollment detail(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        return owned(id, jwt, false);
    }

    @GetMapping("/api/enrollments/{id}/progress")
    Progress progress(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        return new Progress(owned(id, jwt, false), completed(id));
    }

    @PatchMapping("/api/enrollments/{id}/cancel")
    @Transactional
    Enrollment cancel(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        var enrollment = owned(id, jwt, true);
        if ("COMPLETED".equals(enrollment.status())) throw conflict("Completed enrollments cannot be cancelled");
        if ("CANCELLED".equals(enrollment.status())) return enrollment;
        notifications.enqueue(enrollment.userId(), "enrollment:cancelled", "An enrollment was cancelled.");
        db.sql("DELETE FROM lesson_progress WHERE enrollment_id=:id").param("id", id).update();
        return db.sql("UPDATE enrollments SET status='CANCELLED', progress=0, updated_at=now() WHERE id=:id RETURNING " + COLUMNS)
            .param("id", id).query(Enrollment.class).single();
    }

    @PostMapping("/api/enrollments/{id}/lessons/{lessonId}/complete")
    @Transactional
    Progress complete(@PathVariable long id, @PathVariable long lessonId, @AuthenticationPrincipal Jwt jwt) {
        var enrollment = owned(id, jwt, true);
        if (enrollment.userId() != user(jwt)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if ("CANCELLED".equals(enrollment.status())) throw conflict("Enrollment was cancelled");
        var available = courses.lessonIds(enrollment.courseId(), jwt);
        if (!available.contains(lessonId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Lesson is not part of this course");
        if ("COMPLETED".equals(enrollment.status())) return new Progress(enrollment, completed(id));
        int added = db.sql("INSERT INTO lesson_progress(enrollment_id,lesson_id) VALUES (:id,:lesson) ON CONFLICT DO NOTHING")
            .params(Map.of("id", id, "lesson", lessonId)).update();
        if (added > 0) notifications.enqueue(enrollment.userId(), "lesson:completed", "Lesson progress saved.");
        var lessons = completed(id);
        int percent = (int) (100 * lessons.stream().filter(available::contains).count() / available.size());
        var assessment = courses.assessment(enrollment.courseId(), jwt);
        boolean passed = assessment == null || hasPassed(id, assessment.id());
        return new Progress(updateProgress(enrollment, percent, passed, jwt), lessons);
    }

    record Submission(@NotNull @jakarta.validation.constraints.Size(min=1,max=40)
                      List<@NotNull @Min(0) Integer> choices) {}
    record Attempt(long id, long assessmentId, int score, boolean passed, OffsetDateTime submittedAt) {}

    @PostMapping("/api/enrollments/{id}/assessments/{assessmentId}/submit")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Attempt submit(@PathVariable long id, @PathVariable long assessmentId,
                   @Valid @RequestBody Submission input, @AuthenticationPrincipal Jwt jwt) {
        var enrollment = owned(id, jwt, true);
        if (enrollment.userId() != user(jwt)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if ("CANCELLED".equals(enrollment.status()) || enrollment.progress() != 100) {
            throw conflict("Complete the course lessons first");
        }
        var assessment = courses.assessment(enrollment.courseId(), jwt);
        if (assessment == null || assessment.id() != assessmentId) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var grade = courses.grade(enrollment.courseId(), assessmentId, input.choices(), jwt);
        var attempt = db.sql("""
            INSERT INTO assessment_attempts(enrollment_id,assessment_id,score,passed,submitted_at)
            VALUES (:enrollment,:assessment,:score,:passed,clock_timestamp())
            RETURNING id,assessment_id,score,passed,submitted_at
            """).params(Map.of("enrollment", id, "assessment", assessmentId, "score", grade.score(), "passed", grade.passed()))
            .query(Attempt.class).single();
        notifications.enqueue(enrollment.userId(), "assessment:completed", "Assessment scored " + grade.score() + "%.");
        if (grade.passed()) updateProgress(enrollment, 100, true, jwt);
        return attempt;
    }

    @GetMapping("/api/enrollments/{id}/assessment-attempts")
    List<Attempt> attempts(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        owned(id, jwt, false);
        return db.sql("""
            SELECT attempt.id, attempt.assessment_id, attempt.score, attempt.passed, attempt.submitted_at
            FROM assessment_attempts attempt
            JOIN enrollments enrollment ON enrollment.id = attempt.enrollment_id
            WHERE enrollment.id = :id AND attempt.submitted_at >= enrollment.enrolled_at
            ORDER BY attempt.id DESC LIMIT 100
            """).param("id", id).query(Attempt.class).list();
    }

    private boolean hasPassed(long id, long assessment) {
        return db.sql("""
            SELECT EXISTS (
                SELECT 1 FROM assessment_attempts attempt
                JOIN enrollments enrollment ON enrollment.id = attempt.enrollment_id
                WHERE enrollment.id = :id AND attempt.assessment_id = :assessment AND attempt.passed
                    AND attempt.submitted_at >= enrollment.enrolled_at
            )
            """).params(Map.of("id", id, "assessment", assessment)).query(Boolean.class).single();
    }

    private Enrollment updateProgress(Enrollment enrollment, int percent, boolean passed, Jwt jwt) {
        if ("COMPLETED".equals(enrollment.status())) return enrollment;
        boolean finished = percent == 100 && passed;
        var updated = db.sql("""
            UPDATE enrollments SET status=CASE WHEN :finished THEN 'COMPLETED' ELSE 'IN_PROGRESS' END,
                progress=:percent, started_at=coalesce(started_at,now()), updated_at=now(),
                completed_at=CASE WHEN :finished THEN coalesce(completed_at,now()) ELSE NULL END
            WHERE id=:id RETURNING
            """ + COLUMNS).params(Map.of("id", enrollment.id(), "percent", percent, "finished",finished))
            .query(Enrollment.class).single();
        if (finished) {
            certificates.issue(updated, courses.learningCourse(updated.courseId(), jwt), jwt);
            notifications.enqueue(updated.userId(), "certificate:generated", "Your SkillBridge certificate is ready.");
        }
        return updated;
    }

    private List<Long> completed(long id) {
        return db.sql("SELECT lesson_id FROM lesson_progress WHERE enrollment_id=:id ORDER BY lesson_id")
            .param("id", id).query(Long.class).list();
    }

    private Enrollment owned(long id, Jwt jwt, boolean lock) {
        var enrollment = db.sql("SELECT " + COLUMNS + " FROM enrollments WHERE id=:id" + (lock ? " FOR UPDATE" : ""))
            .param("id", id).query(Enrollment.class).optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (enrollment.userId() != user(jwt) && !admin(jwt)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return enrollment;
    }

    private static long user(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }

    private static boolean admin(Jwt jwt) {
        return "ADMIN".equals(jwt.getClaimAsString("role"));
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
