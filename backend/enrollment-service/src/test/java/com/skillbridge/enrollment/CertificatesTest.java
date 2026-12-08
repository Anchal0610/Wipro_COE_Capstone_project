package com.skillbridge.enrollment;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class CertificatesTest {
    @Test
    void rendersSkillBridgeLandscapeCertificateContainingCredentialDetails() throws Exception {
        var certificates = new Certificates(
            mock(JdbcClient.class),
            "https://skillbridge.outlawed.live/",
            "http://localhost:8085");
        UUID id = UUID.fromString("6fd66879-c7df-47f7-a69e-edae3d3f62ea");
        var item = new Certificates.Certificate(
            id,
            1L,
            2L,
            "Anchal Gupta",
            "Corporate Communication Skills & Executive Storytelling",
            "Kabir Sharma",
            OffsetDateTime.of(2026, 12, 8, 10, 0, 0, 0, ZoneOffset.UTC),
            null);

        byte[] pdf = certificates.render(item);
        assertThat(pdf).isNotEmpty();

        try (var document = Loader.loadPDF(pdf)) {
            assertThat(document.getNumberOfPages()).isEqualTo(1);
            var box = document.getPage(0).getMediaBox();
            assertThat(box.getWidth()).isGreaterThan(box.getHeight());
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("SkillBridge");
            assertThat(text).contains("CERTIFICATE OF COMPLETION");
            assertThat(text).contains("Anchal Gupta");
            assertThat(text).contains("Corporate Communication Skills & Executive Storytelling");
            assertThat(text).contains("Kabir Sharma");
            assertThat(text).contains("December 08, 2026");
            assertThat(text).contains("SkillBridge Learning Administration");
            assertThat(text).contains(id.toString());
            assertThat(text).contains("https://skillbridge.outlawed.live/verify/" + id);
        }
    }
}
