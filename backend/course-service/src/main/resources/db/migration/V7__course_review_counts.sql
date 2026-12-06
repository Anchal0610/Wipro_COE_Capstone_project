ALTER TABLE courses ADD COLUMN review_count bigint NOT NULL DEFAULT 0;

UPDATE courses
SET rating = summary.rating, review_count = summary.review_count
FROM (
    SELECT course_id, avg(rating) AS rating, count(*) AS review_count
    FROM course_reviews
    GROUP BY course_id
) summary
WHERE courses.id = summary.course_id;
