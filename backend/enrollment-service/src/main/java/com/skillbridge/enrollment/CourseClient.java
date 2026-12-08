package com.skillbridge.enrollment;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.client.*;
import org.springframework.web.server.ResponseStatusException;

@Component
class CourseClient {
    private final RestClient client;

    CourseClient(@Value("${COURSE_SERVICE_URL:http://${COURSE_SERVICE_HOST:localhost}:8082}") String url) {
        var request = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build());
        request.setReadTimeout(Duration.ofSeconds(4));
        client = RestClient.builder().baseUrl(url).requestFactory(request).build();
    }

    record CatalogCourse(long id, String title, String instructorName, String status, int capacity, Long prerequisiteId) {}
    record CatalogPage(List<CatalogCourse> content) {}
    record Module(List<Lesson> lessons) {}
    record Lesson(long id) {}
    record Assessment(long id) {}
    record Grade(int score, boolean passed) {}

    Assessment assessment(long id, Jwt jwt) {
        try {
            return get("/api/courses/{id}/assessment", id, jwt, Assessment.class);
        } catch (ResponseStatusException failure) {
            if (failure.getStatusCode().equals(HttpStatus.NOT_FOUND)) return null;
            throw failure;
        }
    }

    Grade grade(long course, long assessment, List<Integer> choices, Jwt jwt) {
        try {
            var grade = client.post().uri("/internal/courses/{id}/assessments/{assessment}/grade", course, assessment)
                .headers(headers -> headers.setBearerAuth(jwt.getTokenValue())).body(java.util.Map.of("choices", choices))
                .retrieve().body(Grade.class);
            if (grade != null) return grade;
        } catch (HttpClientErrorException.BadRequest invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Check submitted answers");
        } catch (RestClientException unavailable) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Course Service could not score the assessment");
        }
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Grade unavailable");
    }

    CatalogCourse course(long id, Jwt jwt) {
        return get("/api/courses/{id}", id, jwt, CatalogCourse.class);
    }

    CatalogCourse learningCourse(long id, Jwt jwt) {
        return get("/internal/courses/{id}/learning", id, jwt, CatalogCourse.class);
    }

    List<Long> orderedLessonIds(long courseId, Jwt jwt) {
        return java.util.Arrays.stream(get("/api/courses/{id}/modules", courseId, jwt, Module[].class))
            .flatMap(module -> module.lessons().stream()).map(Lesson::id).toList();
    }

    List<CatalogCourse> publishedCourses(Jwt jwt) {
        try {
            var page = client.get().uri("/api/courses?size=20")
                .headers(headers -> headers.setBearerAuth(jwt.getTokenValue()))
                .retrieve().body(CatalogPage.class);
            return page == null || page.content() == null ? List.of() : page.content();
        } catch (RestClientException unavailable) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Course Service could not list courses");
        }
    }

    Set<Long> lessonIds(long courseId, Jwt jwt) {
        return java.util.Arrays.stream(get("/api/courses/{id}/modules", courseId, jwt, Module[].class))
            .flatMap(module -> module.lessons().stream()).map(Lesson::id).collect(Collectors.toUnmodifiableSet());
    }

    private <T> T get(String path, long id, Jwt jwt, Class<T> type) {
        try {
            var result = client.get().uri(path, id).headers(headers -> headers.setBearerAuth(jwt.getTokenValue()))
                .retrieve().body(type);
            if (result != null) return result;
        } catch (HttpClientErrorException.NotFound missing) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Course does not exist or is unavailable");
        } catch (RestClientException unavailable) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Course Service could not answer");
        }
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Course Service returned no data");
    }
}
