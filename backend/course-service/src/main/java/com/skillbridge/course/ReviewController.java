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

    record Review(long userId, String displayName, int rating, String comment, OffsetDateTime updatedAt,
                  long helpfulCount, boolean helpfulByMe) {}
    record ReviewInput(@Min(1) @Max(5) int rating, @NotBlank @Size(max=1000) String comment) {}
    record Engagement(long likesCount, boolean likedByMe) {}
    record HelpfulState(long helpfulCount, boolean helpfulByMe) {}

    @GetMapping("/api/courses/{id}/reviews")
    List<Review> list(@PathVariable long id, @RequestParam(defaultValue="0") @Min(0) int page,
                      @AuthenticationPrincipal Jwt jwt) {
        ensureVisible(id, jwt);
        long viewer = jwt == null ? -1L : Long.parseLong(jwt.getSubject());
        return db.sql("""
            SELECT r.user_id, r.display_name, r.rating, r.comment, r.updated_at,
                   (SELECT count(*) FROM review_helpful h WHERE h.course_id = r.course_id AND h.review_user_id = r.user_id) AS helpful_count,
                   EXISTS(SELECT 1 FROM review_helpful h WHERE h.course_id = r.course_id AND h.review_user_id = r.user_id AND h.voter_user_id = :viewer) AS helpful_by_me
            FROM course_reviews r
            WHERE r.course_id = :id
            ORDER BY helpful_count DESC, r.updated_at DESC, r.user_id
            LIMIT 30 OFFSET :offset
            """).param("id", id).param("viewer", viewer).param("offset", page * 30L).query(Review.class).list();
    }

    @PostMapping("/api/courses/{id}/reviews")
    @Transactional
    Review save(@PathVariable long id, @Valid @RequestBody ReviewInput input, @AuthenticationPrincipal Jwt jwt) {
        if (!"EMPLOYEE".equals(jwt.getClaimAsString("role"))) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        content.requireCourseAccess(id, jwt);
        db.sql("SELECT id FROM courses WHERE id=:id FOR UPDATE").param("id", id).query(Long.class)
            .optional().orElseThrow(CatalogController::missing);
        long user = Long.parseLong(jwt.getSubject());
        var review = db.sql("""
            INSERT INTO course_reviews(course_id,user_id,display_name,rating,comment)
            VALUES (:id,:user,:name,:rating,:comment)
            ON CONFLICT(course_id,user_id) DO UPDATE SET display_name=excluded.display_name,rating=excluded.rating,
                comment=excluded.comment,updated_at=now()
            RETURNING user_id,display_name,rating,comment,updated_at,
                (SELECT count(*) FROM review_helpful h WHERE h.course_id = :id AND h.review_user_id = :user) AS helpful_count,
                EXISTS(SELECT 1 FROM review_helpful h WHERE h.course_id = :id AND h.review_user_id = :user AND h.voter_user_id = :user) AS helpful_by_me
            """).param("id", id).param("user", user).param("name", jwt.getClaimAsString("name"))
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

    @GetMapping("/api/courses/{id}/engagement")
    Engagement engagement(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        ensureVisible(id, jwt);
        long viewer = jwt == null ? -1L : Long.parseLong(jwt.getSubject());
        long count = db.sql("SELECT count(*) FROM course_likes WHERE course_id=:id").param("id", id).query(Long.class).single();
        boolean liked = viewer > 0 && db.sql("SELECT count(*) FROM course_likes WHERE course_id=:id AND user_id=:user")
            .param("id", id).param("user", viewer).query(Long.class).single() > 0;
        return new Engagement(count, liked);
    }

    @PostMapping("/api/courses/{id}/like")
    @Transactional
    Engagement toggleLike(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        ensureVisible(id, jwt);
        long user = Long.parseLong(jwt.getSubject());
        int deleted = db.sql("DELETE FROM course_likes WHERE course_id=:id AND user_id=:user")
            .param("id", id).param("user", user).update();
        boolean liked = deleted == 0;
        if (liked) {
            db.sql("INSERT INTO course_likes(course_id, user_id) VALUES (:id, :user) ON CONFLICT DO NOTHING")
                .param("id", id).param("user", user).update();
        }
        long count = db.sql("SELECT count(*) FROM course_likes WHERE course_id=:id").param("id", id).query(Long.class).single();
        return new Engagement(count, liked);
    }

    @PostMapping("/api/courses/{id}/reviews/{reviewUserId}/helpful")
    @Transactional
    HelpfulState toggleHelpful(@PathVariable long id, @PathVariable long reviewUserId, @AuthenticationPrincipal Jwt jwt) {
        ensureVisible(id, jwt);
        boolean exists = db.sql("SELECT count(*) FROM course_reviews WHERE course_id=:id AND user_id=:author")
            .param("id", id).param("author", reviewUserId).query(Long.class).single() > 0;
        if (!exists) throw CatalogController.missing();
        long voter = Long.parseLong(jwt.getSubject());
        int deleted = db.sql("DELETE FROM review_helpful WHERE course_id=:id AND review_user_id=:author AND voter_user_id=:voter")
            .param("id", id).param("author", reviewUserId).param("voter", voter).update();
        boolean helpful = deleted == 0;
        if (helpful) {
            db.sql("INSERT INTO review_helpful(course_id, review_user_id, voter_user_id) VALUES (:id, :author, :voter) ON CONFLICT DO NOTHING")
                .param("id", id).param("author", reviewUserId).param("voter", voter).update();
        }
        long count = db.sql("SELECT count(*) FROM review_helpful WHERE course_id=:id AND review_user_id=:author")
            .param("id", id).param("author", reviewUserId).query(Long.class).single();
        return new HelpfulState(count, helpful);
    }

    private void ensureVisible(long id, Jwt jwt) {
        var status = db.sql("SELECT status FROM courses WHERE id=:id").param("id", id).query(String.class)
            .optional().orElseThrow(CatalogController::missing);
        if (!"PUBLISHED".equals(status) && !CatalogController.admin(jwt)) throw CatalogController.missing();
    }
}
