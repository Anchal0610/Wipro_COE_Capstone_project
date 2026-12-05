ALTER TABLE courses ADD COLUMN rating double precision NOT NULL DEFAULT 0;
CREATE TABLE course_reviews (
    course_id bigint NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    user_id bigint NOT NULL,
    display_name varchar(121) NOT NULL,
    rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment varchar(1000) NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (course_id,user_id)
);
