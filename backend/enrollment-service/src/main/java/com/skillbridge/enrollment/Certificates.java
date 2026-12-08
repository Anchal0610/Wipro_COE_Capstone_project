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

    // SkillBridge brand palette
    private static final float[] BG_SAGE = {245, 247, 244};
    private static final float[] WHITE = {255, 255, 255};
    private static final float[] WATERMARK = {244, 248, 245};
    private static final float[] EMERALD = {9, 91, 71};
    private static final float[] EMERALD_DEEP = {6, 68, 53};
    private static final float[] MINT_SURFACE = {216, 238, 226};
    private static final float[] PILL_BG = {237, 244, 238};
    private static final float[] BORDER_SAGE = {175, 197, 184};
    private static final float[] INK_DARK = {23, 43, 53};
    private static final float[] INK_MUTED = {75, 98, 93};
    private static final float[] GOLD = {197, 139, 42};
    private static final float[] GOLD_SOFT = {228, 194, 122};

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
        var serifBold = new PDType1Font(Standard14Fonts.FontName.TIMES_BOLD);
        var serifItalic = new PDType1Font(Standard14Fonts.FontName.TIMES_ITALIC);
        var landscape = new PDRectangle(PDRectangle.A4.getHeight(), PDRectangle.A4.getWidth());

        try (var document = new PDDocument(); var output = new ByteArrayOutputStream()) {
            var page = new PDPage(landscape);
            document.addPage(page);
            float width = page.getMediaBox().getWidth();
            float height = page.getMediaBox().getHeight();
            float centerX = width / 2f;

            try (var canvas = new PDPageContentStream(document, page)) {
                drawBackdropAndFrame(canvas, width, height, centerX);
                drawBrandHeader(canvas, bold, width);

                // Certificate heading flanked by gold lines
                drawCenteredTracked(canvas, bold, "CERTIFICATE OF COMPLETION", 13f, centerX, 444f, 3.0f, EMERALD);
                setStroke(canvas, GOLD, 1.1f);
                canvas.moveTo(148f, 448.5f);
                canvas.lineTo(256f, 448.5f);
                canvas.moveTo(width - 256f, 448.5f);
                canvas.lineTo(width - 148f, 448.5f);
                canvas.stroke();

                drawCentered(canvas, serifItalic, "This certifies that", 13f, centerX, 411f, INK_MUTED);

                // Recipient name in classic serif with emerald & gold divider
                String recipient = safeText(item.employeeName(), "SkillBridge Learner");
                float nameSize = fitFontSize(serifBold, recipient, 34f, 20f, 620f);
                drawCentered(canvas, serifBold, recipient, nameSize, centerX, 360f, INK_DARK);

                setStroke(canvas, EMERALD, 1.3f);
                canvas.moveTo(205f, 340f);
                canvas.lineTo(centerX - 16f, 340f);
                canvas.moveTo(centerX + 16f, 340f);
                canvas.lineTo(width - 205f, 340f);
                canvas.stroke();
                drawDiamond(canvas, centerX, 340f, 5f, GOLD);

                // Course completion details
                drawCentered(canvas, regular,
                    "has successfully completed the curriculum and mastery assessment for",
                    11.5f, centerX, 312f, INK_MUTED);

                float afterCourseY = drawCenteredWrapped(canvas, bold,
                    safeText(item.courseTitle(), "SkillBridge Course"),
                    19f, centerX, 279f, 620f, 23f, EMERALD);

                String issuedDate = item.issuedAt() != null ? ISSUED_FORMAT.format(item.issuedAt()) : "";
                String metaLine = "Instructor: " + safeText(item.instructorName(), "SkillBridge Faculty")
                    + (issuedDate.isBlank() ? "" : "   |   Issued " + issuedDate);
                drawCentered(canvas, regular, metaLine, 10.5f, centerX, afterCourseY - 8f, INK_MUTED);

                // Footer: Left signature, Center official rosette seal, Right verification details
                drawSignatureBlock(canvas, bold, regular, 168f);
                drawOfficialSeal(canvas, bold, centerX, 108f);
                drawVerificationBlock(canvas, bold, regular, item, issuedDate, width - 68f);
            }
            document.save(output);
            return output.toByteArray();
        }
    }

    private static void drawBackdropAndFrame(PDPageContentStream canvas, float width, float height, float centerX)
            throws IOException {
        setFill(canvas, BG_SAGE);
        canvas.addRect(0f, 0f, width, height);
        canvas.fill();

        setFill(canvas, WHITE);
        canvas.addRect(26f, 26f, width - 52f, height - 52f);
        canvas.fill();

        // Subtle bridge-arch watermark behind body text
        drawBridgeEmblem(canvas, centerX, 240f, 155f, WATERMARK, WATERMARK);

        // Left architectural emerald spine + gold accent stripe
        setFill(canvas, EMERALD);
        canvas.addRect(26f, 26f, 13f, height - 52f);
        canvas.fill();

        setFill(canvas, GOLD);
        canvas.addRect(42f, 26f, 2.5f, height - 52f);
        canvas.fill();

        // Soft mint header band
        setFill(canvas, PILL_BG);
        canvas.addRect(44.5f, height - 114f, width - 70.5f, 88f);
        canvas.fill();

        // Outer emerald frame & inner sage border
        setStroke(canvas, EMERALD, 1.8f);
        canvas.addRect(26f, 26f, width - 52f, height - 52f);
        canvas.stroke();

        setStroke(canvas, BORDER_SAGE, 0.8f);
        canvas.addRect(52f, 34f, width - 86f, height - 68f);
        canvas.stroke();

        // Corner accent brackets
        drawCornerAccent(canvas, 52f, 34f, 1f, 1f);
        drawCornerAccent(canvas, width - 34f, 34f, -1f, 1f);
        drawCornerAccent(canvas, 52f, height - 34f, 1f, -1f);
        drawCornerAccent(canvas, width - 34f, height - 34f, -1f, -1f);
    }

    private static void drawCornerAccent(PDPageContentStream canvas, float x, float y, float dx, float dy)
            throws IOException {
        setStroke(canvas, GOLD, 1.4f);
        canvas.moveTo(x, y + dy * 14f);
        canvas.lineTo(x, y);
        canvas.lineTo(x + dx * 14f, y);
        canvas.stroke();
        drawDiamond(canvas, x, y, 3.2f, EMERALD);
    }

    private static void drawBrandHeader(PDPageContentStream canvas, PDType1Font bold, float width) throws IOException {
        float bx = 72f;
        float by = 501f;
        fillRoundedRect(canvas, bx, by, 38f, 38f, 8f, MINT_SURFACE);
        strokeRoundedRect(canvas, bx, by, 38f, 38f, 8f, BORDER_SAGE, 0.9f);
        drawBridgeEmblem(canvas, bx + 19f, by + 16f, 12f, EMERALD, GOLD);

        drawText(canvas, bold, "SkillBridge", 20f, 121f, 519f, INK_DARK);
        drawTrackedText(canvas, bold, "ENTERPRISE LEARNING & UPSKILLING", 7.5f, 122f, 504f, 1.3f, INK_MUTED);

        float pillW = 148f;
        float pillH = 24f;
        float pillX = width - 68f - pillW;
        float pillY = 508f;
        fillRoundedRect(canvas, pillX, pillY, pillW, pillH, 12f, WHITE);
        strokeRoundedRect(canvas, pillX, pillY, pillW, pillH, 12f, BORDER_SAGE, 1.0f);
        drawCenteredTracked(canvas, bold, "VERIFIED CREDENTIAL", 8f, pillX + pillW / 2f, pillY + 8.5f, 1.1f, EMERALD);
    }

    private static void drawBridgeEmblem(PDPageContentStream canvas, float cx, float baseY, float radius,
                                         float[] archColor, float[] dotColor) throws IOException {
        float strokeWidth = Math.max(1.8f, radius * 0.18f);
        setStroke(canvas, archColor, strokeWidth);
        canvas.setLineCapStyle(1);
        canvas.moveTo(cx - radius, baseY);
        canvas.curveTo(cx - radius * 0.55f, baseY + radius * 1.15f,
            cx + radius * 0.55f, baseY + radius * 1.15f,
            cx + radius, baseY);
        canvas.stroke();

        setStroke(canvas, archColor, strokeWidth * 0.75f);
        canvas.moveTo(cx - radius * 0.9f, baseY - strokeWidth * 1.9f);
        canvas.lineTo(cx + radius * 0.9f, baseY - strokeWidth * 1.9f);
        canvas.stroke();

        fillCircle(canvas, cx, baseY + radius * 1.05f, Math.max(2.4f, radius * 0.22f), dotColor);
    }

    private static void drawSignatureBlock(PDPageContentStream canvas, PDType1Font bold, PDType1Font regular,
                                           float centerX) throws IOException {
        float baseY = 112f;
        setStroke(canvas, INK_DARK, 1.3f);
        canvas.setLineCapStyle(1);
        canvas.setLineJoinStyle(1);
        // Sweeping initial capital flourish + flowing pen stroke
        canvas.moveTo(centerX - 66f, baseY + 12f);
        canvas.curveTo(centerX - 60f, baseY + 26f, centerX - 42f, baseY + 24f, centerX - 50f, baseY - 2f);
        canvas.curveTo(centerX - 55f, baseY - 12f, centerX - 38f, baseY + 6f, centerX - 28f, baseY + 6f);
        canvas.curveTo(centerX - 20f, baseY + 6f, centerX - 22f, baseY - 4f, centerX - 12f, baseY + 2f);
        canvas.curveTo(centerX - 2f, baseY + 8f, centerX + 6f, baseY - 2f, centerX + 18f, baseY + 5f);
        canvas.curveTo(centerX + 28f, baseY + 10f, centerX + 36f, baseY - 3f, centerX + 66f, baseY + 2f);
        canvas.stroke();

        setStroke(canvas, BORDER_SAGE, 1.0f);
        canvas.moveTo(centerX - 96f, 98f);
        canvas.lineTo(centerX + 96f, 98f);
        canvas.stroke();

        drawCentered(canvas, bold, "SkillBridge Learning Administration", 9.5f, centerX, 82f, INK_DARK);
        drawCentered(canvas, regular, "Authorized Program Authority", 8.5f, centerX, 69f, INK_MUTED);
    }

    private static void drawOfficialSeal(PDPageContentStream canvas, PDType1Font bold, float cx, float cy)
            throws IOException {
        // Dual emerald ribbon tails behind seal
        setFill(canvas, EMERALD_DEEP);
        canvas.moveTo(cx - 17f, cy - 10f);
        canvas.lineTo(cx - 25f, cy - 54f);
        canvas.lineTo(cx - 12f, cy - 45f);
        canvas.lineTo(cx - 2f, cy - 54f);
        canvas.lineTo(cx - 2f, cy - 10f);
        canvas.closePath();
        canvas.fill();

        setFill(canvas, EMERALD);
        canvas.moveTo(cx + 2f, cy - 10f);
        canvas.lineTo(cx + 2f, cy - 54f);
        canvas.lineTo(cx + 12f, cy - 45f);
        canvas.lineTo(cx + 25f, cy - 54f);
        canvas.lineTo(cx + 17f, cy - 10f);
        canvas.closePath();
        canvas.fill();

        // 24-point scalloped gold rosette
        int points = 24;
        float outerR = 36f;
        float innerR = 31.5f;
        setFill(canvas, GOLD);
        for (int i = 0; i < points * 2; i++) {
            double angle = (Math.PI * i) / points;
            float r = (i % 2 == 0) ? outerR : innerR;
            float x = cx + (float) (r * Math.cos(angle));
            float y = cy + (float) (r * Math.sin(angle));
            if (i == 0) canvas.moveTo(x, y);
            else canvas.lineTo(x, y);
        }
        canvas.closePath();
        canvas.fill();

        fillCircle(canvas, cx, cy, 29.5f, WHITE);
        fillCircle(canvas, cx, cy, 27.5f, EMERALD);

        setStroke(canvas, GOLD_SOFT, 0.9f);
        strokeCircle(canvas, cx, cy, 24f);

        drawBridgeEmblem(canvas, cx, cy + 2f, 9f, WHITE, GOLD_SOFT);
        drawCenteredTracked(canvas, bold, "VERIFIED", 6f, cx, cy - 14f, 0.8f, MINT_SURFACE);
    }

    private static void drawVerificationBlock(PDPageContentStream canvas, PDType1Font bold, PDType1Font regular,
                                              Certificate item, String issuedDate, float rightX) throws IOException {
        float topY = issuedDate.isBlank() ? 116f : 124f;
        drawRightAligned(canvas, bold, "CERTIFICATE ID", 7.5f, rightX, topY, INK_MUTED);
        drawRightAligned(canvas, regular, item.id().toString(), 8.5f, rightX, topY - 12f, INK_DARK);

        String verifyUrl = publicUrl + "/verify/" + item.id();
        float urlSize = fitFontSize(regular, verifyUrl, 8f, 6.2f, 245f);
        drawRightAligned(canvas, bold, "VERIFY ONLINE", 7.5f, rightX, topY - 30f, INK_MUTED);
        drawRightAligned(canvas, regular, verifyUrl, urlSize, rightX, topY - 42f, EMERALD);
    }

    private static void fillRoundedRect(PDPageContentStream canvas, float x, float y, float w, float h, float r,
                                        float[] rgb) throws IOException {
        setFill(canvas, rgb);
        traceRoundedRect(canvas, x, y, w, h, r);
        canvas.fill();
    }

    private static void strokeRoundedRect(PDPageContentStream canvas, float x, float y, float w, float h, float r,
                                          float[] rgb, float lineWidth) throws IOException {
        setStroke(canvas, rgb, lineWidth);
        traceRoundedRect(canvas, x, y, w, h, r);
        canvas.stroke();
    }

    private static void traceRoundedRect(PDPageContentStream canvas, float x, float y, float w, float h, float r)
            throws IOException {
        float k = CIRCLE_KAPPA * r;
        canvas.moveTo(x + r, y);
        canvas.lineTo(x + w - r, y);
        canvas.curveTo(x + w - r + k, y, x + w, y + r - k, x + w, y + r);
        canvas.lineTo(x + w, y + h - r);
        canvas.curveTo(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h);
        canvas.lineTo(x + r, y + h);
        canvas.curveTo(x + r - k, y + h, x, y + h - r + k, x, y + h - r);
        canvas.lineTo(x, y + r);
        canvas.curveTo(x, y + r - k, x + r - k, y, x + r, y);
        canvas.closePath();
    }

    private static void fillCircle(PDPageContentStream canvas, float cx, float cy, float r, float[] rgb)
            throws IOException {
        setFill(canvas, rgb);
        traceCircle(canvas, cx, cy, r);
        canvas.fill();
    }

    private static void strokeCircle(PDPageContentStream canvas, float cx, float cy, float r) throws IOException {
        traceCircle(canvas, cx, cy, r);
        canvas.stroke();
    }

    private static void traceCircle(PDPageContentStream canvas, float cx, float cy, float r) throws IOException {
        float k = CIRCLE_KAPPA * r;
        canvas.moveTo(cx + r, cy);
        canvas.curveTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r);
        canvas.curveTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy);
        canvas.curveTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r);
        canvas.curveTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy);
        canvas.closePath();
    }

    private static void drawDiamond(PDPageContentStream canvas, float cx, float cy, float r, float[] rgb)
            throws IOException {
        setFill(canvas, rgb);
        canvas.moveTo(cx, cy + r);
        canvas.lineTo(cx + r, cy);
        canvas.lineTo(cx, cy - r);
        canvas.lineTo(cx - r, cy);
        canvas.closePath();
        canvas.fill();
    }

    private static void setFill(PDPageContentStream canvas, float[] rgb) throws IOException {
        canvas.setNonStrokingColor(rgb[0] / 255f, rgb[1] / 255f, rgb[2] / 255f);
    }

    private static void setStroke(PDPageContentStream canvas, float[] rgb, float width) throws IOException {
        canvas.setStrokingColor(rgb[0] / 255f, rgb[1] / 255f, rgb[2] / 255f);
        canvas.setLineWidth(width);
    }

    private static float fitFontSize(PDType1Font font, String text, float maxSize, float minSize, float maxWidth)
            throws IOException {
        String clean = sanitize(font, text);
        float size = maxSize;
        while (size > minSize && font.getStringWidth(clean) * size / 1000f > maxWidth) {
            size -= 0.5f;
        }
        return size;
    }

    private static void drawText(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                 float x, float y, float[] rgb) throws IOException {
        String clean = sanitize(font, text);
        setFill(canvas, rgb);
        canvas.beginText();
        canvas.setFont(font, size);
        canvas.newLineAtOffset(x, y);
        canvas.showText(clean);
        canvas.endText();
    }

    private static void drawTrackedText(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                        float x, float y, float tracking, float[] rgb) throws IOException {
        String clean = sanitize(font, text);
        setFill(canvas, rgb);
        canvas.beginText();
        canvas.setFont(font, size);
        canvas.setCharacterSpacing(tracking);
        canvas.newLineAtOffset(x, y);
        canvas.showText(clean);
        canvas.setCharacterSpacing(0f);
        canvas.endText();
    }

    private static void drawCenteredTracked(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                            float centerX, float y, float tracking, float[] rgb) throws IOException {
        String clean = sanitize(font, text);
        float trackedWidth = font.getStringWidth(clean) * size / 1000f + Math.max(0, clean.length() - 1) * tracking;
        drawTrackedText(canvas, font, clean, size, centerX - trackedWidth / 2f, y, tracking, rgb);
    }

    private static void drawCentered(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                     float centerX, float y, float[] rgb) throws IOException {
        String clean = sanitize(font, text);
        float textWidth = font.getStringWidth(clean) * size / 1000f;
        drawText(canvas, font, clean, size, centerX - textWidth / 2f, y, rgb);
    }

    private static void drawRightAligned(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                         float rightX, float y, float[] rgb) throws IOException {
        String clean = sanitize(font, text);
        float textWidth = font.getStringWidth(clean) * size / 1000f;
        drawText(canvas, font, clean, size, rightX - textWidth, y, rgb);
    }

    private static float drawCenteredWrapped(PDPageContentStream canvas, PDType1Font font, String text, float size,
                                             float centerX, float startY, float maxWidth, float lineHeight,
                                             float[] rgb) throws IOException {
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
            drawCentered(canvas, font, line, size, centerX, y, rgb);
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
