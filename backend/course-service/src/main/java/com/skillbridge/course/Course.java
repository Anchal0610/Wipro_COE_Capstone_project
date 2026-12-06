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
    Long prerequisiteId;
    String instructorName;
    String difficulty;
    int duration;
    int capacity;
    @Column(insertable = false, updatable = false) double rating;
    @Column(insertable = false, updatable = false) long reviewCount;
    String status;
    String thumbnailUrl;
    long createdBy;
    Instant createdAt;
    Instant updatedAt;
    Instant publishedAt;

    View view() {
        return new View(id, title, shortDescription, description, categoryId, prerequisiteId, instructorName, difficulty,
            duration, capacity, rating, status, publishedAt, thumbnailUrl, reviewCount);
    }

    record View(Long id, String title, String shortDescription, String description, Long categoryId, Long prerequisiteId,
                String instructorName, String difficulty, int duration, int capacity, double rating, String status, Instant publishedAt, String thumbnailUrl, long reviewCount) {}
}
