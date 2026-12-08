CREATE TABLE course_likes (
    course_id bigint NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    user_id bigint NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (course_id, user_id)
);

CREATE TABLE review_helpful (
    course_id bigint NOT NULL,
    review_user_id bigint NOT NULL,
    voter_user_id bigint NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (course_id, review_user_id, voter_user_id),
    FOREIGN KEY (course_id, review_user_id) REFERENCES course_reviews(course_id, user_id) ON DELETE CASCADE
);
