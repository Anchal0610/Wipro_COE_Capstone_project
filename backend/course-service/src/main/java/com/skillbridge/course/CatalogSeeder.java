package com.skillbridge.course;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Idempotently seeds SkillBridge's default course catalog, categories, multi-module lessons,
 * assessments, likes, and reviews.
 */
@Service
class CatalogSeeder {
    private static final long SEED_LOCK_KEY = 172913787L;

    private static final Map<String, String> CATEGORY_THUMBNAILS = Map.of(
        "Java Development", "/images/courses/java-development.webp",
        "Spring Boot", "/images/courses/spring-boot.webp",
        "React Development", "/images/courses/react-development.webp",
        "Database Management", "/images/courses/database-management.webp",
        "DevOps", "/images/courses/devops.webp",
        "Cybersecurity", "/images/courses/cybersecurity.webp",
        "Cloud Computing", "/images/courses/cloud-computing.webp",
        "Professional Skills", "/images/courses/professional-skills.webp"
    );

    private static final List<SeedCourse> DEFAULT_COURSES = List.of(
        new SeedCourse("Java Programming Fundamentals", "Java Development", "BEGINNER", 90, "Priya Nair",
            "Write a method that totals a list of expenses. Decide how to handle an empty list before writing a loop."),
        new SeedCourse("Spring Boot Microservices", "Spring Boot", "INTERMEDIATE", 140, "Priya Nair",
            "Sketch the boundary between an order service and a catalog. Decide which service owns the price assigned to an order."),
        new SeedCourse("React Frontend Development", "React Development", "BEGINNER", 110, "Sneha Kapoor",
            "Break a searchable list into a filter, a result list, and a state owner. Explain why the filtered items can be derived."),
        new SeedCourse("PostgreSQL Essentials", "Database Management", "INTERMEDIATE", 95, "Ananya Iyer",
            "Create a table for workshop registrations with a unique participant and workshop pair. Try the duplicate insert and inspect the error."),
        new SeedCourse("Docker for Developers", "DevOps", "BEGINNER", 85, "Arjun Mehta",
            "Compare an image, a container, and a named volume using a database example. Identify which one contains persistent data."),
        new SeedCourse("Git and GitHub", "DevOps", "BEGINNER", 60, "Arjun Mehta",
            "Create a topic branch and make two focused commits. Compare the files against the default branch before opening a pull request."),
        new SeedCourse("REST API Development", "Spring Boot", "INTERMEDIATE", 120, "Priya Nair",
            "Design an endpoint for a seat reservation. Choose separate response codes for an invalid request, missing course, and full course."),
        new SeedCourse("Spring Security and JWT", "Cybersecurity", "ADVANCED", 150, "Rohan Verma",
            "Separate authentication from authorization. Outline what your service must check before accepting a bearer token."),
        new SeedCourse("AWS Cloud Fundamentals", "Cloud Computing", "BEGINNER", 105, "Arjun Mehta",
            "Draw an application with an HTTP entry point, a private datastore, and object storage. List which components need public access."),
        new SeedCourse("CI/CD with GitHub Actions", "DevOps", "INTERMEDIATE", 100, "Arjun Mehta",
            "Write the stages for validating a pull request. Make tests a prerequisite for any deployment job."),
        new SeedCourse("Software Testing with JUnit", "Java Development", "INTERMEDIATE", 80, "Priya Nair",
            "Write a test for a function that rounds down a score. Include cases just below, at, and above a pass threshold."),
        new SeedCourse("Redis Fundamentals", "Database Management", "INTERMEDIATE", 75, "Ananya Iyer",
            "Pick a sensible expiry for a cached catalog. Explain what should happen when a course is archived before the cache expires."),
        new SeedCourse("Agile Software Development", "Professional Skills", "BEGINNER", 65, "Kabir Sharma",
            "Split a dashboard request into a small first release and follow-up stories. Give each story an observable acceptance condition."),
        new SeedCourse("Web Application Security", "Cybersecurity", "ADVANCED", 135, "Rohan Verma",
            "List the inputs of a private file upload endpoint. Explain where to verify ownership, file signature, and maximum size."),
        new SeedCourse("Corporate Communication Skills", "Professional Skills", "BEGINNER", 55, "Kabir Sharma",
            "Write a short project update describing one outcome, one blocker, and the decision needed to move forward.")
    );

    private record SeedCourse(String title, String category, String difficulty, int duration,
                              String instructor, String lesson) {}

    private record Reviewer(long userId, String name, int rating, String comment) {}

    private static final List<Reviewer> DEMO_REVIEWERS = List.of(
        new Reviewer(9001L, "Priya Nair", 5,
            "Crystal-clear progression from fundamentals to production trade-offs. The step-by-step lab made the concepts stick immediately."),
        new Reviewer(9002L, "Arjun Mehta", 5,
            "Practical enterprise examples without fluff. Directly helped our team tighten up code reviews and deployment checks."),
        new Reviewer(9003L, "Sneha Kapoor", 4,
            "Well-structured modules and a fair mastery quiz at the end. Worth bookmarking as a quick team reference.")
    );

    record SeedResult(int categoriesCreated, int coursesCreated, int coursesUpdated, int totalSeedCourses,
                      int modulesCreated, int assessmentsCreated, int reviewsCreated) {
        SeedResult(int categoriesCreated, int coursesCreated, int coursesUpdated, int totalSeedCourses) {
            this(categoriesCreated, coursesCreated, coursesUpdated, totalSeedCourses, 0, 0, 0);
        }
    }

    private final JdbcClient db;
    private final ObjectMapper json;

    CatalogSeeder(JdbcClient db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    /**
     * Inserts missing default categories and courses, and enriches seeded courses with
     * multi-module lessons, assessments, likes, and reviews idempotently.
     */
    @Transactional
    public SeedResult seed(long createdBy) {
        db.sql("SELECT pg_advisory_xact_lock(:key)").param("key", SEED_LOCK_KEY).query((rs, i) -> true).single();

        int categoriesCreated = 0;
        for (String category : CATEGORY_THUMBNAILS.keySet()) {
            categoriesCreated += db.sql("INSERT INTO categories(name) VALUES (:name) ON CONFLICT (name) DO NOTHING")
                .param("name", category)
                .update();
        }

        int coursesCreated = 0;
        int coursesUpdated = 0;
        int modulesCreated = 0;
        int assessmentsCreated = 0;
        int reviewsCreated = 0;

        for (int index = 0; index < DEFAULT_COURSES.size(); index++) {
            SeedCourse entry = DEFAULT_COURSES.get(index);
            String thumbnailUrl = CATEGORY_THUMBNAILS.get(entry.category());
            String fullDescription = entry.lesson()
                + " This progressive track walks through core mental models, hands-on implementation, "
                + "production failure modes, and a final mastery assessment.";

            var insertedId = db.sql("""
                INSERT INTO courses(title, short_description, description, category_id, instructor_name, difficulty,
                    duration, capacity, status, thumbnail_url, created_by, published_at)
                SELECT :title, :summary, :description, id, :instructor, :difficulty, :duration, 40, 'PUBLISHED',
                    :thumbnailUrl, :createdBy, now()
                FROM categories WHERE name = :category AND NOT EXISTS (SELECT 1 FROM courses WHERE title = :title)
                RETURNING id
                """)
                .param("title", entry.title())
                .param("summary", entry.lesson())
                .param("description", fullDescription)
                .param("instructor", entry.instructor())
                .param("difficulty", entry.difficulty())
                .param("duration", entry.duration())
                .param("category", entry.category())
                .param("thumbnailUrl", thumbnailUrl)
                .param("createdBy", createdBy)
                .query(Long.class)
                .optional();

            long courseId;
            if (insertedId.isPresent()) {
                courseId = insertedId.get();
                coursesCreated++;
            } else {
                courseId = db.sql("SELECT id FROM courses WHERE title = :title ORDER BY id LIMIT 1")
                    .param("title", entry.title())
                    .query(Long.class)
                    .single();
                int updated = db.sql("""
                    UPDATE courses
                    SET thumbnail_url = coalesce(thumbnail_url, :thumbnailUrl),
                        instructor_name = CASE WHEN instructor_name = 'SkillBridge Learning Team' THEN :instructor ELSE instructor_name END,
                        difficulty = CASE WHEN instructor_name = 'SkillBridge Learning Team' THEN :difficulty ELSE difficulty END,
                        duration = CASE WHEN duration = 25 THEN :duration ELSE duration END,
                        description = CASE WHEN length(description) < length(:description) THEN :description ELSE description END
                    WHERE id = :id
                    """)
                    .param("id", courseId)
                    .param("thumbnailUrl", thumbnailUrl)
                    .param("instructor", entry.instructor())
                    .param("difficulty", entry.difficulty())
                    .param("duration", entry.duration())
                    .param("description", fullDescription)
                    .update();
                coursesUpdated += updated;
            }

            modulesCreated += ensureModules(courseId, entry);
            assessmentsCreated += ensureAssessment(courseId, entry);
            reviewsCreated += ensureEngagement(courseId, index);
        }

        return new SeedResult(
            categoriesCreated,
            coursesCreated,
            coursesUpdated,
            DEFAULT_COURSES.size(),
            modulesCreated,
            assessmentsCreated,
            reviewsCreated
        );
    }

    private int ensureModules(long courseId, SeedCourse entry) {
        int existingModules = db.sql("SELECT count(*) FROM course_modules WHERE course_id = :id")
            .param("id", courseId).query(Integer.class).single();
        int created = 0;

        if (existingModules == 0) {
            insertModuleWithLessons(courseId, "1. Foundations & Architecture", 1, List.of(
                new SeedLesson("Core Concepts & Mental Model", "TEXT",
                    "Understand the foundational principles behind " + entry.title() + ". "
                    + "Focus on clear boundaries, predictable state, and measurable outcomes before writing code."),
                new SeedLesson("Real-World System Context", "RESOURCE",
                    "Explore how enterprise engineering teams apply " + entry.category()
                    + " standards in production services, code reviews, and incident postmortems.")
            ));
            created++;
        }

        if (existingModules <= 1) {
            insertModuleWithLessons(courseId, "2. Hands-On Implementation", 2, List.of(
                new SeedLesson("Guided Practice Lab", "TEXT",
                    entry.lesson() + " Document your assumptions, test boundary inputs, and verify every failure path."),
                new SeedLesson("Production Patterns & Edge Cases", "TEXT",
                    "Walk through common bottlenecks, observability hooks, and defensive checks needed when shipping "
                    + entry.title() + " to live traffic.")
            ));
            insertModuleWithLessons(courseId, "3. Verification & Mastery", 3, List.of(
                new SeedLesson("Review Checklist & Pitfalls", "TEXT",
                    "Use this pre-merge checklist to audit naming, error handling, security boundaries, and rollback safety."),
                new SeedLesson("Capstone Scenario", "TEXT",
                    "Synthesize everything from " + entry.title()
                    + " into an end-to-end solution and prepare for the final assessment.")
            ));
            created += 2;
        }
        return created;
    }

    private record SeedLesson(String title, String type, String content) {}

    private void insertModuleWithLessons(long courseId, String title, int position, List<SeedLesson> lessons) {
        long moduleId = db.sql(
            "INSERT INTO course_modules(course_id, title, position) VALUES (:id, :title, :pos) RETURNING id")
            .param("id", courseId)
            .param("title", title)
            .param("pos", position)
            .query(Long.class)
            .single();
        for (int i = 0; i < lessons.size(); i++) {
            SeedLesson lesson = lessons.get(i);
            db.sql("""
                INSERT INTO lessons(module_id, title, type, content, position)
                VALUES (:module, :title, :type, :content, :pos)
                """)
                .param("module", moduleId)
                .param("title", lesson.title())
                .param("type", lesson.type())
                .param("content", lesson.content())
                .param("pos", i + 1)
                .update();
        }
    }

    private int ensureAssessment(long courseId, SeedCourse entry) {
        int exists = db.sql("SELECT count(*) FROM assessments WHERE course_id = :id")
            .param("id", courseId).query(Integer.class).single();
        if (exists > 0) return 0;

        var questions = List.of(
            Map.of(
                "prompt", "What is the primary engineering goal emphasized in " + entry.title() + "?",
                "choices", List.of(
                    "Clear boundaries, edge-case handling, and verifiable behavior",
                    "Skipping validation to ship faster",
                    "Coupling all modules into a single shared file"
                ),
                "correctIndex", 0
            ),
            Map.of(
                "prompt", "When applying " + entry.category() + " practices in production, what should happen before deployment?",
                "choices", List.of(
                    "Disable automated checks on the main branch",
                    "Verify tests, failure modes, and rollback readiness",
                    "Hardcode environment secrets in source control"
                ),
                "correctIndex", 1
            ),
            Map.of(
                "prompt", "Which habit best demonstrates mastery of " + entry.title() + "?",
                "choices", List.of(
                    "Ignoring empty or invalid inputs",
                    "Documenting assumptions and testing boundary cases",
                    "Repeating identical logic across every module"
                ),
                "correctIndex", 1
            )
        );
        try {
            String payload = json.writeValueAsString(questions);
            db.sql("""
                INSERT INTO assessments(course_id, title, pass_percent, questions)
                VALUES (:id, :title, 70, CAST(:questions AS jsonb))
                ON CONFLICT (course_id) DO NOTHING
                """)
                .param("id", courseId)
                .param("title", entry.title() + " Mastery Check")
                .param("questions", payload)
                .update();
            return 1;
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize seeded assessment", ex);
        }
    }

    private int ensureEngagement(long courseId, int courseIndex) {
        int created = 0;
        for (int i = 0; i < 4; i++) {
            long likerId = 9001L + ((courseIndex + i) % 6);
            db.sql("""
                INSERT INTO course_likes(course_id, user_id) VALUES (:courseId, :userId)
                ON CONFLICT (course_id, user_id) DO NOTHING
                """)
                .param("courseId", courseId)
                .param("userId", likerId)
                .update();
        }

        int existingReviews = db.sql("SELECT count(*) FROM course_reviews WHERE course_id = :id")
            .param("id", courseId).query(Integer.class).single();
        if (existingReviews == 0) {
            for (Reviewer reviewer : DEMO_REVIEWERS) {
                created += db.sql("""
                    INSERT INTO course_reviews(course_id, user_id, display_name, rating, comment)
                    VALUES (:courseId, :userId, :name, :rating, :comment)
                    ON CONFLICT (course_id, user_id) DO NOTHING
                    """)
                    .param("courseId", courseId)
                    .param("userId", reviewer.userId())
                    .param("name", reviewer.name())
                    .param("rating", reviewer.rating())
                    .param("comment", reviewer.comment())
                    .update();
            }
            for (long voterId : List.of(9004L, 9005L)) {
                db.sql("""
                    INSERT INTO review_helpful(course_id, review_user_id, voter_user_id)
                    VALUES (:courseId, 9001, :voterId)
                    ON CONFLICT (course_id, review_user_id, voter_user_id) DO NOTHING
                    """)
                    .param("courseId", courseId)
                    .param("voterId", voterId)
                    .update();
            }
            db.sql("""
                UPDATE courses
                SET rating = (SELECT coalesce(round(avg(rating)::numeric, 2)::double precision, 0) FROM course_reviews WHERE course_id = :id),
                    review_count = (SELECT count(*) FROM course_reviews WHERE course_id = :id)
                WHERE id = :id
                """)
                .param("id", courseId)
                .update();
        }
        return created;
    }
}
