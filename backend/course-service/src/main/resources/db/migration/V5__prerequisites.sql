ALTER TABLE courses ADD COLUMN prerequisite_id bigint REFERENCES courses(id);
ALTER TABLE courses ADD CONSTRAINT course_not_own_prerequisite CHECK (prerequisite_id IS NULL OR prerequisite_id <> id);
