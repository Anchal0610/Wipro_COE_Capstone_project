package com.skillbridge.course;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "courses")
class Course {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    String title;
    String shortDescription;
    @Column(columnDefinition = "text") String description;
    Long categoryId;
    String instructorName;
    String difficulty;
    int duration;
    int capacity;
    String status;
    long createdBy;
    Instant createdAt;
    Instant updatedAt;
    Instant publishedAt;

    View view() {
        return new View(id, title, shortDescription, description, categoryId, instructorName, difficulty,
            duration, capacity, status, publishedAt);
    }

    record View(Long id, String title, String shortDescription, String description, Long categoryId,
                String instructorName, String difficulty, int duration, int capacity, String status, Instant publishedAt) {}
}
