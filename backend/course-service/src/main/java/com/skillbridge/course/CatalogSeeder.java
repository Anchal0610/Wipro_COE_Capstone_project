package com.skillbridge.course;

import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Idempotently seeds SkillBridge's default course catalog, categories, modules, and lessons.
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
        new SeedCourse("Java Programming Fundamentals", "Java Development",
            "Write a method that totals a list of expenses. Decide how to handle an empty list before writing a loop."),
        new SeedCourse("Spring Boot Microservices", "Spring Boot",
            "Sketch the boundary between an order service and a catalog. Decide which service owns the price assigned to an order."),
        new SeedCourse("React Frontend Development", "React Development",
            "Break a searchable list into a filter, a result list, and a state owner. Explain why the filtered items can be derived."),
        new SeedCourse("PostgreSQL Essentials", "Database Management",
            "Create a table for workshop registrations with a unique participant and workshop pair. Try the duplicate insert and inspect the error."),
        new SeedCourse("Docker for Developers", "DevOps",
            "Compare an image, a container, and a named volume using a database example. Identify which one contains persistent data."),
        new SeedCourse("Git and GitHub", "DevOps",
            "Create a topic branch and make two focused commits. Compare the files against the default branch before opening a pull request."),
        new SeedCourse("REST API Development", "Spring Boot",
            "Design an endpoint for a seat reservation. Choose separate response codes for an invalid request, missing course, and full course."),
        new SeedCourse("Spring Security and JWT", "Cybersecurity",
            "Separate authentication from authorization. Outline what your service must check before accepting a bearer token."),
        new SeedCourse("AWS Cloud Fundamentals", "Cloud Computing",
            "Draw an application with an HTTP entry point, a private datastore, and object storage. List which components need public access."),
        new SeedCourse("CI/CD with GitHub Actions", "DevOps",
            "Write the stages for validating a pull request. Make tests a prerequisite for any deployment job."),
        new SeedCourse("Software Testing with JUnit", "Java Development",
            "Write a test for a function that rounds down a score. Include cases just below, at, and above a pass threshold."),
        new SeedCourse("Redis Fundamentals", "Database Management",
            "Pick a sensible expiry for a cached catalog. Explain what should happen when a course is archived before the cache expires."),
        new SeedCourse("Agile Software Development", "Professional Skills",
            "Split a dashboard request into a small first release and follow-up stories. Give each story an observable acceptance condition."),
        new SeedCourse("Web Application Security", "Cybersecurity",
            "List the inputs of a private file upload endpoint. Explain where to verify ownership, file signature, and maximum size."),
        new SeedCourse("Corporate Communication Skills", "Professional Skills",
            "Write a short project update describing one outcome, one blocker, and the decision needed to move forward.")
    );

    private record SeedCourse(String title, String category, String lesson) {}

    record SeedResult(int categoriesCreated, int coursesCreated, int coursesUpdated, int totalSeedCourses) {}

    private final JdbcClient db;

    CatalogSeeder(JdbcClient db) {
        this.db = db;
    }

    /**
     * Inserts missing default categories and courses without modifying existing courses.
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
        for (SeedCourse entry : DEFAULT_COURSES) {
            String thumbnailUrl = CATEGORY_THUMBNAILS.get(entry.category());
            var insertedId = db.sql("""
                INSERT INTO courses(title, short_description, description, category_id, instructor_name, difficulty,
                    duration, capacity, status, thumbnail_url, created_by, published_at)
                SELECT :title, :summary, :summary, id, 'SkillBridge Learning Team', 'BEGINNER', 25, 30, 'PUBLISHED',
                    :thumbnailUrl, :createdBy, now()
                FROM categories WHERE name = :category AND NOT EXISTS (SELECT 1 FROM courses WHERE title = :title)
                RETURNING id
                """)
                .param("title", entry.title())
                .param("summary", entry.lesson())
                .param("category", entry.category())
                .param("thumbnailUrl", thumbnailUrl)
                .param("createdBy", createdBy)
                .query(Long.class)
                .optional();

            if (insertedId.isPresent()) {
                long moduleId = db.sql(
                    "INSERT INTO course_modules(course_id, title, position) VALUES (:id, 'Practice exercise', 1) RETURNING id")
                    .param("id", insertedId.get())
                    .query(Long.class)
                    .single();
                db.sql(
                    "INSERT INTO lessons(module_id, title, type, content, position) VALUES (:module, 'Apply what you learned', 'TEXT', :text, 1)")
                    .param("module", moduleId)
                    .param("text", entry.lesson())
                    .update();
                coursesCreated++;
            } else if (thumbnailUrl != null) {
                coursesUpdated += db.sql(
                    "UPDATE courses SET thumbnail_url = :thumbnailUrl WHERE title = :title AND thumbnail_url IS NULL")
                    .param("title", entry.title())
                    .param("thumbnailUrl", thumbnailUrl)
                    .update();
            }
        }

        return new SeedResult(categoriesCreated, coursesCreated, coursesUpdated, DEFAULT_COURSES.size());
    }
}
