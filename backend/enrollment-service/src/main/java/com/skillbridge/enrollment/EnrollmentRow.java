package com.skillbridge.enrollment;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;

@Entity
@Table(name = "enrollments")
class EnrollmentRow {
    @Id
    private long id;
    @Column(name = "user_id")
    private long userId;
    @Column(name = "course_id")
    private long courseId;
    private String status;
    private int progress;
    @Column(name = "enrolled_at")
    private OffsetDateTime enrolledAt;
    @Column(name = "completed_at")
    private OffsetDateTime completedAt;

    protected EnrollmentRow() {}

    EnrollmentController.Enrollment toResponse() {
        return new EnrollmentController.Enrollment(id, userId, courseId, status, progress, enrolledAt, completedAt);
    }
}
