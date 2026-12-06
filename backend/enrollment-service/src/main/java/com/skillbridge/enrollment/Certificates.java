package com.skillbridge.enrollment;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.http.HttpClient;
import java.time.Duration;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class Certificates {
    private static final String FIELDS = "id,enrollment_id,user_id,employee_name,course_title,instructor_name,issued_at,storage_key";
    private final JdbcClient db;
    private final String publicUrl;
    private final RestClient storage;

    Certificates(JdbcClient db, @Value("${PUBLIC_APP_URL:http://localhost:5173}") String publicUrl,
                 @Value("${STORAGE_SERVICE_URL:http://${STORAGE_SERVICE_HOST:localhost}:8085}") String storageUrl) {
        this.db = db;
        this.publicUrl = publicUrl.replaceFirst("/$", "");
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(2)).build());
        factory.setReadTimeout(Duration.ofSeconds(4));
        storage = RestClient.builder().baseUrl(storageUrl).requestFactory(factory).build();
    }

    record Certificate(UUID id, long enrollmentId, long userId, String employeeName, String courseTitle,
                       String instructorName, OffsetDateTime issuedAt, @JsonIgnore String storageKey) {}
    record Verification(UUID id, String courseTitle, OffsetDateTime issuedAt) {}

    void issue(EnrollmentController.Enrollment enrollment, CourseClient.CatalogCourse course, Jwt jwt) {
        db.sql("""
            INSERT INTO certificates(id,enrollment_id,user_id,employee_name,course_title,instructor_name)
            VALUES (:id,:enrollment,:user,:name,:course,:instructor) ON CONFLICT (enrollment_id) DO NOTHING
            """).param("id", UUID.randomUUID()).param("enrollment", enrollment.id()).param("user", enrollment.userId())
            .param("name", jwt.getClaimAsString("name")).param("course", course.title()).param("instructor", course.instructorName()).update();
    }

    @GetMapping("/api/certificates/me")
    List<Certificate> mine(@AuthenticationPrincipal Jwt jwt) {
        return db.sql("SELECT " + FIELDS + " FROM certificates WHERE user_id=:id ORDER BY issued_at DESC LIMIT 100")
            .param("id", Long.valueOf(jwt.getSubject())).query(Certificate.class).list();
    }

    @GetMapping("/api/certificates/{id}")
    Certificate certificate(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) {
        var result = find(id);
        if (result.userId() != Long.parseLong(jwt.getSubject()) && !"ADMIN".equals(jwt.getClaimAsString("role"))) throw missing();
        return result;
    }

    @GetMapping("/api/certificates/verify/{id}")
    Verification verify(@PathVariable UUID id) {
        var certificate = find(id);
        return new Verification(certificate.id(), certificate.courseTitle(), certificate.issuedAt());
    }

    @GetMapping("/api/certificates/{id}/download")
    ResponseEntity<byte[]> download(@PathVariable UUID id, @AuthenticationPrincipal Jwt jwt) throws IOException {
        var item = certificate(id, jwt);
        byte[] bytes = Long.toString(item.userId()).equals(jwt.getSubject()) ? privatePdf(item, jwt) : render(item);
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=skillbridge-" + id + ".pdf").body(bytes);
    }

    record StoredFile(String key) {}

    private byte[] privatePdf(Certificate item, Jwt jwt) throws IOException {
        try {
            if (item.storageKey() != null) {
                byte[] stored = storage.get().uri("/api/storage/files/{key}", item.storageKey())
                    .headers(headers -> headers.setBearerAuth(jwt.getTokenValue())).retrieve().body(byte[].class);
                if (stored != null) return stored;
            } else {
                byte[] bytes = render(item);
                var uploaded = storage.post().uri("/api/storage/files").contentType(MediaType.APPLICATION_PDF)
                    .header("X-File-Name", "skillbridge-" + item.id() + ".pdf")
                    .headers(headers -> headers.setBearerAuth(jwt.getTokenValue())).body(bytes).retrieve().body(StoredFile.class);
                if (uploaded != null) {
                    int saved = db.sql("UPDATE certificates SET storage_key=:key WHERE id=:id AND storage_key IS NULL")
                        .param("key", uploaded.key()).param("id", item.id()).update();
                    if (saved == 0) storage.delete().uri("/api/storage/files/{key}", uploaded.key())
                        .headers(headers -> headers.setBearerAuth(jwt.getTokenValue())).retrieve().toBodilessEntity();
                }
                return bytes;
            }
        } catch (RestClientException unavailable) {
            // Certificate issuance remains durable during an object-storage outage.
        }
        return render(item);
    }

    private byte[] render(Certificate item) throws IOException {
        try (var document = new PDDocument(); var output = new ByteArrayOutputStream()) {
            var page = new PDPage(PDRectangle.A4);
            document.addPage(page);
            try (var canvas = new PDPageContentStream(document, page)) {
                write(canvas, "SkillBridge", 26, 64, 740);
                write(canvas, "CERTIFICATE OF COMPLETION", 18, 64, 690);
                write(canvas, item.employeeName(), 19, 64, 630);
                write(canvas, "Completed " + item.courseTitle(), 14, 64, 588);
                write(canvas, "Instructor: " + item.instructorName(), 12, 64, 546);
                write(canvas, "Issued " + item.issuedAt().toLocalDate(), 12, 64, 516);
                write(canvas, "Certificate ID: " + item.id(), 11, 64, 438);
                write(canvas, publicUrl + "/verify/" + item.id(), 9, 64, 410);
                write(canvas, "SkillBridge Learning Administration", 10, 64, 340);
            }
            document.save(output);
            return output.toByteArray();
        }
    }

    private Certificate find(UUID id) {
        return db.sql("SELECT " + FIELDS + " FROM certificates WHERE id=:id").param("id", id)
            .query(Certificate.class).optional().orElseThrow(Certificates::missing);
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    private static void write(PDPageContentStream canvas, String text, int size, int x, int y) throws IOException {
        var font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
        String clean = text.codePoints().mapToObj(code -> {
            String glyph = new String(Character.toChars(code));
            try { font.encode(glyph); return glyph; } catch (IllegalArgumentException | IOException unsupported) { return "?"; }
        }).reduce("", String::concat);
        StringBuilder line = new StringBuilder();
        for (String word : clean.split(" ")) {
            if (font.getStringWidth(line + word) * size / 1000 > 450 && !line.isEmpty()) {
                printLine(canvas, font, line.toString(), size, x, y);
                y -= size + 3;
                line.setLength(0);
            }
            line.append(word).append(' ');
        }
        if (!line.isEmpty()) printLine(canvas, font, line.toString(), size, x, y);
    }

    private static void printLine(PDPageContentStream canvas, PDType1Font font, String text, int size, int x, int y) throws IOException {
        canvas.beginText();
        canvas.setFont(font, size);
        canvas.newLineAtOffset(x, y);
        canvas.showText(text);
        canvas.endText();
    }
}
