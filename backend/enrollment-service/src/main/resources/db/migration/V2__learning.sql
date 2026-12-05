ALTER TABLE enrollments
    ADD COLUMN status varchar(16) NOT NULL DEFAULT 'ENROLLED' CHECK (status IN ('ENROLLED','IN_PROGRESS','COMPLETED','CANCELLED')),
    ADD COLUMN enrolled_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN started_at timestamptz,
    ADD COLUMN completed_at timestamptz,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX enrollments_capacity ON enrollments(course_id) WHERE status <> 'CANCELLED';
CREATE TABLE lesson_progress (
    enrollment_id bigint NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    lesson_id bigint NOT NULL,
    completed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(enrollment_id, lesson_id)
);
