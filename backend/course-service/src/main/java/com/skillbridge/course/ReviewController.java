package com.skillbridge.course;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class ReviewController {
    private final JdbcClient db;
    private final ContentController content;

    ReviewController(JdbcClient db, ContentController content) {
        this.db = db;
        this.content = content;
    }

    record Review(String displayName, int rating, String comment, OffsetDateTime updatedAt) {}
    record ReviewInput(@Min(1) @Max(5) int rating, @NotBlank @Size(max=1000) String comment) {}

    @GetMapping("/api/courses/{id}/reviews")
    List<Review> list(@PathVariable long id, @RequestParam(defaultValue="0") @Min(0) int page,
                      @AuthenticationPrincipal Jwt jwt) {
        var status = db.sql("SELECT status FROM courses WHERE id=:id").param("id", id).query(String.class)
            .optional().orElseThrow(CatalogController::missing);
        if (!"PUBLISHED".equals(status) && !CatalogController.admin(jwt)) throw CatalogController.missing();
        return db.sql("""
            SELECT display_name,rating,comment,updated_at FROM course_reviews
            WHERE course_id=:id ORDER BY updated_at DESC,user_id LIMIT 30 OFFSET :offset
            """).param("id", id).param("offset", page * 30L).query(Review.class).list();
    }

    @PostMapping("/api/courses/{id}/reviews")
    @Transactional
    Review save(@PathVariable long id, @Valid @RequestBody ReviewInput input, @AuthenticationPrincipal Jwt jwt) {
        if (!"EMPLOYEE".equals(jwt.getClaimAsString("role"))) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        content.requireCourseAccess(id, jwt);
        db.sql("SELECT id FROM courses WHERE id=:id FOR UPDATE").param("id", id).query(Long.class)
            .optional().orElseThrow(CatalogController::missing);
        var review = db.sql("""
            INSERT INTO course_reviews(course_id,user_id,display_name,rating,comment)
            VALUES (:id,:user,:name,:rating,:comment)
            ON CONFLICT(course_id,user_id) DO UPDATE SET display_name=excluded.display_name,rating=excluded.rating,
                comment=excluded.comment,updated_at=now()
            RETURNING display_name,rating,comment,updated_at
            """).param("id", id).param("user", Long.parseLong(jwt.getSubject())).param("name", jwt.getClaimAsString("name"))
            .param("rating", input.rating()).param("comment", input.comment().strip()).query(Review.class).single();
        db.sql("""
            UPDATE courses
            SET (rating, review_count) = (
                SELECT coalesce(avg(rating), 0), count(*) FROM course_reviews WHERE course_id=:id
            )
            WHERE id=:id
            """)
            .param("id", id).update();
        return review;
    }
}
