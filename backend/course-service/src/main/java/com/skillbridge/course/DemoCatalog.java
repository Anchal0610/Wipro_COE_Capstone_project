package com.skillbridge.course;

import java.util.List;
import java.util.Map;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
class DemoCatalog {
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

    private final JdbcClient db;

    DemoCatalog(JdbcClient db) {
        this.db = db;
    }

    record Result(int created, int skipped) {}
    private record Seed(String title, String category, String lesson) {}

    private static final List<Seed> COURSES = List.of(
        new Seed("Java Programming Fundamentals", "Java Development", "Write a method that totals a list of expenses. Decide how to handle an empty list before writing a loop."),
        new Seed("Spring Boot Microservices", "Spring Boot", "Sketch the boundary between an order service and a catalog. Decide which service owns the price assigned to an order."),
        new Seed("React Frontend Development", "React Development", "Break a searchable list into a filter, a result list, and a state owner. Explain why the filtered items can be derived."),
        new Seed("PostgreSQL Essentials", "Database Management", "Create a table for workshop registrations with a unique participant and workshop pair. Try the duplicate insert and inspect the error."),
        new Seed("Docker for Developers", "DevOps", "Compare an image, a container, and a named volume using a database example. Identify which one contains persistent data."),
        new Seed("Git and GitHub", "DevOps", "Create a topic branch and make two focused commits. Compare the files against the default branch before opening a pull request."),
        new Seed("REST API Development", "Spring Boot", "Design an endpoint for a seat reservation. Choose separate response codes for an invalid request, missing course, and full course."),
        new Seed("Spring Security and JWT", "Cybersecurity", "Separate authentication from authorization. Outline what your service must check before accepting a bearer token."),
        new Seed("AWS Cloud Fundamentals", "Cloud Computing", "Draw an application with an HTTP entry point, a private datastore, and object storage. List which components need public access."),
        new Seed("CI/CD with GitHub Actions", "DevOps", "Write the stages for validating a pull request. Make tests a prerequisite for any deployment job."),
        new Seed("Software Testing with JUnit", "Java Development", "Write a test for a function that rounds down a score. Include cases just below, at, and above a pass threshold."),
        new Seed("Redis Fundamentals", "Database Management", "Pick a sensible expiry for a cached catalog. Explain what should happen when a course is archived before the cache expires."),
        new Seed("Agile Software Development", "Professional Skills", "Split a dashboard request into a small first release and follow-up stories. Give each story an observable acceptance condition."),
        new Seed("Web Application Security", "Cybersecurity", "List the inputs of a private file upload endpoint. Explain where to verify ownership, file signature, and maximum size."),
        new Seed("Corporate Communication Skills", "Professional Skills", "Write a short project update describing one outcome, one blocker, and the decision needed to move forward.")
    );

    @Transactional
    public Result seed(long createdBy, boolean publish) {
        db.sql("SELECT pg_advisory_xact_lock(172913787)").query((rs, i) -> true).single();
        int created = 0;
        for (var course : COURSES) {
            if (add(course.title(), course.category(), course.lesson(), createdBy, publish)) created++;
        }
        return new Result(created, COURSES.size() - created);
    }

    private boolean add(String title, String category, String lesson, long createdBy, boolean publish) {
        String thumbnailUrl = CATEGORY_THUMBNAILS.get(category);
        var course = db.sql("""
            INSERT INTO courses(title, short_description, description, category_id, instructor_name, difficulty,
                duration, capacity, status, thumbnail_url, published_at, created_by)
            SELECT :title, :summary, :summary, id, 'SkillBridge Learning Team', 'BEGINNER', 25, 30, :status, :thumbnailUrl, CASE WHEN :publish THEN now() END, :createdBy
            FROM categories WHERE name=:category AND NOT EXISTS (SELECT 1 FROM courses WHERE lower(title)=lower(:title))
            RETURNING id
            """).param("title", title).param("summary", lesson).param("category", category)
            .param("thumbnailUrl", thumbnailUrl).param("status", publish ? "PUBLISHED" : "DRAFT")
            .param("publish", publish).param("createdBy", createdBy).query(Long.class).optional();
        if (publish && course.isEmpty() && thumbnailUrl != null) {
            db.sql("UPDATE courses SET thumbnail_url = :thumbnailUrl WHERE title = :title AND thumbnail_url IS NULL")
                .param("title", title).param("thumbnailUrl", thumbnailUrl).update();
        }
        course.ifPresent(id -> {
            long module = db.sql("INSERT INTO course_modules(course_id,title,position) VALUES (:id,'Practice exercise',1) RETURNING id")
                .param("id", id).query(Long.class).single();
            db.sql("INSERT INTO lessons(module_id,title,type,content,position) VALUES (:module,'Apply what you learned','TEXT',:text,1)")
                .param("module", module).param("text", lesson).update();
        });
        return course.isPresent();
    }
}


@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "skillbridge.demo.catalog", havingValue = "true")
class DemoCatalogStartup {
    @Bean
    ApplicationRunner seedDemoCatalog(DemoCatalog catalog) {
        return args -> catalog.seed(0, true);
    }
}
