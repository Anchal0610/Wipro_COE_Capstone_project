package com.skillbridge.enrollment;

import com.fasterxml.jackson.annotation.JsonIgnore;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@RestController
class Certificates {
    private static final String FIELDS = "id,enrollment_id,user_id,employee_name,course_title,instructor_name,issued_at,storage_key";
    private static final float CIRCLE_KAPPA = 0.5522847498f;
    private static final DateTimeFormatter ISSUED_FORMAT = DateTimeFormatter.ofPattern("MMMM dd, yyyy", Locale.ENGLISH);
    private static final float[][] ARC_PALETTE = {
        {114, 192, 67},   // green
        {45, 155, 183},   // teal
        {45, 79, 142},    // navy
        {108, 104, 172},  // periwinkle
        {194, 33, 112},   // magenta
        {238, 118, 36},   // orange
        {246, 201, 39}    // gold
    };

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

    byte[] render(Certificate item) throws IOException {
        var regular = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
        var bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
        try (var document = new PDDocument(); var output = new ByteArrayOutputStream()) {
            var page = new PDPage(PDRectangle.A4);
            document.addPage(page);
            float width = page.getMediaBox().getWidth();
            float height = page.getMediaBox().getHeight();
            float centerX = width / 2f;

            try (var canvas = new PDPageContentStream(document, page)) {
                drawCanvasFrame(canvas, width, height);
                drawHeaderBrand(canvas, bold);
                drawDottedRingEmblem(canvas, bold, 492f, 750f);
                drawColorArc(canvas);

                // Title block nestled inside the colorful arc
                drawText(canvas, bold, "Enterprise Learning Program", 14f, 128f, 636f, 20, 26, 36);
                drawText(canvas, regular, "SkillBridge - Course Completion", 14.5f, 128f, 610f, 38, 46, 62);
                drawTrackedText(canvas, bold, "CERTIFICATE", 30f, 128f, 558f, 3.2f, 12, 18, 28);
                drawTrackedText(canvas, regular, "AWARDED TO", 17f, 128f, 434f, 1.4f, 64, 72, 84);

                // Centered recipient name and horizontal rule
                String recipient = safeText(item.employeeName(), "SkillBridge Learner");
                float nameSize = fitFontSize(bold, recipient, 22f, 15f, 460f);
                drawCentered(canvas, bold, recipient, nameSize, centerX, 314f, 34, 42, 54);

                setStroke(canvas, 74, 85, 104, 0.9f);
                canvas.moveTo(56f, 296f);
                canvas.lineTo(width - 56f, 296f);
                canvas.stroke();

                // Completion description
                drawCentered(canvas, regular, "For successfully completing the SkillBridge course on",
                    11.5f, centerX, 272f, 51, 60, 72);
                float nextY = drawCenteredWrapped(canvas, bold, safeText(item.courseTitle(), "SkillBridge Course"),
                    13.5f, centerX, 252f, 450f, 18f, 20, 32, 52);

                String issuedDate = item.issuedAt() != null
                    ? ISSUED_FORMAT.format(item.issuedAt())
                    : "";
                String instructorLine = "Instructed by " + safeText(item.instructorName(), "SkillBridge Faculty")
                    + (issuedDate.isBlank() ? "" : "  |  Issued " + issuedDate);
                drawCentered(canvas, regular, instructorLine, 10.5f, centerX, nextY - 6f, 71, 85, 105);

                // Signature flourish and authority footer
                drawSignature(canvas, centerX, 168f);
                setStroke(canvas, 100, 116, 139, 0.8f);
                canvas.moveTo(centerX - 95f, 152f);
                canvas.lineTo(centerX + 95f, 152f);
                canvas.stroke();

                drawCentered(canvas, bold, "SkillBridge Learning Administration", 10f, centerX, 135f, 30, 41, 59);
                drawCentered(canvas, regular, "Authorized Program Authority", 9f, centerX, 121f, 71, 85, 105);
                drawCentered(canvas, regular, "SkillBridge Enterprise Learning", 9f, centerX, 108f, 71, 85, 105);

                // Bottom metadata inside border
                drawText(canvas, regular, "Cert ID: " + item.id(), 8.5f, 40f, 48f, 71, 85, 105);
                drawText(canvas, regular, "Verify: " + publicUrl + "/verify/" + item.id(), 8f, 40f, 35f, 55, 84, 140);

                if (!issuedDate.isBlank()) {
                    drawRightAligned(canvas, regular, "Issued: " + issuedDate, 8.5f, width - 40f, 48f, 71, 85, 105);
                }
                drawRightAligned(canvas, bold, "Verified Digital Credential", 8f, width - 40f, 35f, 55, 84, 140);
            }
            document.save(output);
            return output.toByteArray();
        }
    }

    private static void drawCanvasFrame(PDPageContentStream canvas, float width, float height) throws IOException {
        setFill(canvas, 246, 248, 251);
        canvas.addRect(0f, 0f, width, height);
        canvas.fill();

        setStroke(canvas, 55, 84, 140, 1.3f);
        canvas.addRect(18f, 18f, width - 36f, height - 36f);
        canvas.stroke();
    }

    private static void drawHeaderBrand(PDPageContentStream canvas, PDType1Font bold) throws IOException {
        fillCircle(canvas, 56f, 766f, 11.5f, 114, 192, 67);
        fillCircle(canvas, 66f, 766f, 8f, 9, 91, 71);
        drawText(canvas, bold, "skillbridge", 19f, 82f, 760f, 55, 65, 81);
    }

    private static void drawDottedRingEmblem(PDPageContentStream canvas, PDType1Font bold, float cx, float cy)
            throws IOException {
        float[] radii = {36f, 27f, 19f};
        int[] counts = {18, 14, 10};
        float[] dotRadii = {2.4f, 2.0f, 1.6f};

        for (int ring = 0; ring < radii.length; ring++) {
            int count = counts[ring];
            float r = radii[ring];
            float dr = dotRadii[ring];
            for (int i = 0; i < count; i++) {
                double angle = (2.0 * Math.PI * i) / count;
                float x = cx + (float) (r * Math.cos(angle));
                float y = cy + (float) (r * Math.sin(angle));
                float[] rgb = ARC_PALETTE[(i + ring * 2) % ARC_PALETTE.length];
                fillCircle(canvas, x, y, dr, rgb[0], rgb[1], rgb[2]);
            }
        }
        drawCentered(canvas, bold, "SB", 12.5f, cx, cy - 4.5f, 43, 59, 92);
    }

    private static void drawColorArc(PDPageContentStream canvas) throws IOException {
        float[][] circles = {
            {348f, 694f, 16f},
            {416f, 678f, 20f},
            {474f, 634f, 26f},
            {502f, 562f, 31f},
            {474f, 490f, 26f},
            {416f, 446f, 20f},
            {348f, 430f, 16f}
        };
        for (int i = 0; i < circles.length; i++) {
            float[] c = circles[i];
            float[] rgb = ARC_PALETTE[i];
            fillCircle(canvas, c[0], c[1], c[2], rgb[0], rgb[1], rgb[2]);
        }
    }

    private static void drawSignature(PDPageContentStream canvas, float cx, float baseY) throws IOException {
        setStroke(canvas, 46, 55, 68, 1.35f);
        canvas.setLineCapStyle(1);
        canvas.setLineJoinStyle(1);
        canvas.moveTo(cx - 72f, baseY - 4f);
        canvas.curveTo(cx - 58f, baseY + 18f, cx - 44f, baseY + 20f, cx - 34f, baseY);
        canvas.curveTo(cx - 26f, baseY - 14f, cx - 12f, baseY + 14f, cx, baseY + 4f);
        canvas.curveTo(cx + 12f, baseY - 6f, cx + 22f, baseY + 16f, cx + 34f, baseY + 3f);
        canvas.curveTo(cx + 46f, baseY - 8f, cx + 56f, baseY + 8f, cx + 74f, baseY + 1f);
        canvas.stroke();
    }

    private static void fillCircle(PDPageContentStream canvas, float cx, float cy, float r,
                                   float red, float green, float blue) throws IOException {
        setFill(canvas, red, green, blue);
        float k = CIRCLE_KAPPA * r;
        canvas.moveTo(cx + r, cy);
        canvas.curveTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r);
        canvas.curveTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy);
        canvas.curveTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r);
        canvas.curveTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy);
        canvas.closePath();
        canvas.fill();
    }

    private static void setFill(PDPageContentStream canvas, float r, float g, float b) throws IOException {
        canvas.setNonStrokingColor(r / 255f, g / 255f, b / 255f);
    }

    private static void setStroke(PDPageContentStream canvas, float r, float g, float b, float width)
            throws IOException {
        canvas.setStrokingColor(r / 255f, g / 255f, b / 255f);
        canvas.setLineWidth(width);
    }

    private static float fitFontSize(PDType1Font font, String text, float maxSize, float minSize, float maxWidth)
            throws IOException {
        String clean = sanitize(font, text);
        float size = maxSize;
        while (size > minSize && font.getStringWidth(clean) * size / 1000f > maxWidth) {
            size -= 1f;
        }
        return size;
    }

    private static void drawText(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                 float x, float y, float r, float g, float b) throws IOException {
        String clean = sanitize(font, text);
        setFill(canvas, r, g, b);
        canvas.beginText();
        canvas.setFont(font, size);
        canvas.newLineAtOffset(x, y);
        canvas.showText(clean);
        canvas.endText();
    }

    private static void drawTrackedText(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                        float x, float y, float tracking, float r, float g, float b)
            throws IOException {
        String clean = sanitize(font, text);
        setFill(canvas, r, g, b);
        canvas.beginText();
        canvas.setFont(font, size);
        canvas.setCharacterSpacing(tracking);
        canvas.newLineAtOffset(x, y);
        canvas.showText(clean);
        canvas.setCharacterSpacing(0f);
        canvas.endText();
    }

    private static void drawCentered(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                     float centerX, float y, float r, float g, float b) throws IOException {
        String clean = sanitize(font, text);
        float textWidth = font.getStringWidth(clean) * size / 1000f;
        drawText(canvas, font, clean, size, centerX - textWidth / 2f, y, r, g, b);
    }

    private static void drawRightAligned(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                         float rightX, float y, float r, float g, float b) throws IOException {
        String clean = sanitize(font, text);
        float textWidth = font.getStringWidth(clean) * size / 1000f;
        drawText(canvas, font, clean, size, rightX - textWidth, y, r, g, b);
    }

    private static float drawCenteredWrapped(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                             float centerX, float startY, float maxWidth, float lineHeight,
                                             float r, float g, float b) throws IOException {
        String clean = sanitize(font, text);
        List<String> lines = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        for (String word : clean.split("\\s+")) {
            String candidate = current.isEmpty() ? word : current + " " + word;
            if (font.getStringWidth(candidate) * size / 1000f > maxWidth && !current.isEmpty()) {
                lines.add(current.toString());
                current.setLength(0);
                current.append(word);
            } else {
                current.setLength(0);
                current.append(candidate);
            }
        }
        if (!current.isEmpty()) {
            lines.add(current.toString());
        }
        float y = startY;
        for (String line : lines) {
            drawCentered(canvas, font, line, size, centerX, y, r, g, b);
            y -= lineHeight;
        }
        return y;
    }

    private static String safeText(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.strip();
    }

    private static String sanitize(PDType1Font font, String text) {
        return text.codePoints().mapToObj(code -> {
            String glyph = new String(Character.toChars(code));
            try {
                font.encode(glyph);
                return glyph;
            } catch (IllegalArgumentException | IOException unsupported) {
                return "?";
            }
        }).reduce("", String::concat);
    }

    private Certificate find(UUID id) {
        return db.sql("SELECT " + FIELDS + " FROM certificates WHERE id=:id").param("id", id)
            .query(Certificate.class).optional().orElseThrow(Certificates::missing);
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
