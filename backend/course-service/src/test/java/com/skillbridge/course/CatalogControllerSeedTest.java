package com.skillbridge.course;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class CatalogControllerSeedTest {
    private CatalogSeeder seeder;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        seeder = mock(CatalogSeeder.class);
        var controller = new CatalogController(mock(Courses.class), mock(JdbcClient.class), seeder);
        mvc = MockMvcBuilders.standaloneSetup(controller)
            .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
            .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void adminCanSeedCatalog() throws Exception {
        authenticate("42", "ADMIN");
        when(seeder.seed(42L)).thenReturn(new CatalogSeeder.SeedResult(2, 15, 0, 15));

        mvc.perform(post("/api/courses/seed"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.categoriesCreated").value(2))
            .andExpect(jsonPath("$.coursesCreated").value(15))
            .andExpect(jsonPath("$.coursesUpdated").value(0))
            .andExpect(jsonPath("$.totalSeedCourses").value(15));

        verify(seeder).seed(42L);
    }

    @Test
    void employeeCannotSeedCatalog() throws Exception {
        authenticate("7", "EMPLOYEE");

        mvc.perform(post("/api/courses/seed"))
            .andExpect(status().isForbidden());

        verifyNoInteractions(seeder);
    }

    private static void authenticate(String subject, String role) {
        var jwt = Jwt.withTokenValue("test-token")
            .header("alg", "none")
            .subject(subject)
            .claim("role", role)
            .claim("aud", List.of("skillbridge-api"))
            .issuedAt(Instant.now())
            .expiresAt(Instant.now().plusSeconds(300))
            .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }
}
