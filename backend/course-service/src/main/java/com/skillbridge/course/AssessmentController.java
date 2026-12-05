package com.skillbridge.course;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class AssessmentController {
    private final JdbcClient db;
    private final ObjectMapper json;
    private final ContentController content;

    AssessmentController(JdbcClient db, ObjectMapper json, ContentController content) {
        this.db = db;
        this.json = json;
        this.content = content;
    }

    record Question(@NotBlank @Size(max=500) String prompt, @NotNull @Size(min=2,max=6)
        List<@NotBlank @Size(max=200) String> choices, @Min(0) int correctIndex) {}
    record Input(@NotBlank @Size(max=160) String title, @Min(1) @Max(100) int passPercent,
        @NotNull @Size(min=1,max=40) List<@NotNull @Valid Question> questions) {}
    record Assessment(long id, long courseId, String title, int passPercent, String questions) {}
    record PublicQuestion(String prompt, List<String> choices) {}
    record View(long id, String title, int passPercent, List<PublicQuestion> questions) {}
    record Answers(@NotNull @Size(min=1,max=40) List<@NotNull @Min(0) Integer> choices) {}
    record Grade(int score, boolean passed) {}

    @PostMapping("/api/courses/{id}/assessment")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    View create(@PathVariable long id, @Valid @RequestBody Input input, @AuthenticationPrincipal Jwt jwt)
        throws JsonProcessingException {
        CatalogController.requireAdmin(jwt);
        String status = db.sql("SELECT status FROM courses WHERE id=:id FOR UPDATE").param("id", id)
            .query(String.class).optional().orElseThrow(CatalogController::missing);
        if (!"DRAFT".equals(status)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Create assessments before publishing");
        if (input.questions().stream().anyMatch(q -> q.correctIndex() >= q.choices().size())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Correct answer must refer to a choice");
        }
        if (find(id) != null) throw new ResponseStatusException(HttpStatus.CONFLICT, "The course already has an assessment");
        var assessment = db.sql("""
            INSERT INTO assessments(course_id,title,pass_percent,questions)
            VALUES (:id,:title,:pass,CAST(:questions AS jsonb))
            RETURNING id,course_id,title,pass_percent,questions::text AS questions
            """).param("id", id).param("title", input.title()).param("pass", input.passPercent())
            .param("questions", json.writeValueAsString(input.questions())).query(Assessment.class).single();
        return view(assessment);
    }

    @GetMapping("/api/courses/{id}/assessment")
    View assessment(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) throws JsonProcessingException {
        content.requireCourseAccess(id, jwt);
        var assessment = find(id);
        if (assessment == null) throw CatalogController.missing();
        return view(assessment);
    }

    @PostMapping("/internal/courses/{id}/assessments/{assessmentId}/grade")
    Grade grade(@PathVariable long id, @PathVariable long assessmentId, @Valid @RequestBody Answers input,
                @AuthenticationPrincipal Jwt jwt) throws JsonProcessingException {
        content.requireCourseAccess(id, jwt);
        var assessment = find(id);
        if (assessment == null || assessment.id() != assessmentId) throw CatalogController.missing();
        var questions = questions(assessment);
        if (input.choices().size() != questions.size()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Answer every question");
        int correct = 0;
        for (int i = 0; i < questions.size(); i++) {
            int choice = input.choices().get(i);
            if (choice >= questions.get(i).choices().size()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid choice");
            if (questions.get(i).correctIndex() == choice) correct++;
        }
        int score = 100 * correct / questions.size();
        return new Grade(score, score >= assessment.passPercent());
    }

    private Assessment find(long course) {
        return db.sql("SELECT id,course_id,title,pass_percent,questions::text AS questions FROM assessments WHERE course_id=:id")
            .param("id", course).query(Assessment.class).optional().orElse(null);
    }

    private View view(Assessment item) throws JsonProcessingException {
        return new View(item.id(), item.title(), item.passPercent(), questions(item).stream()
            .map(question -> new PublicQuestion(question.prompt(), question.choices())).toList());
    }

    private List<Question> questions(Assessment item) throws JsonProcessingException {
        return json.readValue(item.questions(), new TypeReference<List<Question>>() {});
    }
}
