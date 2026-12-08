package com.skillbridge.gateway;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.security.web.server.context.NoOpServerSecurityContextRepository;

@Configuration(proxyBeanMethods = false)
class GatewaySecurity {
    @Bean ReactiveJwtDecoder decoder(@Value("${JWT_JWKS_URL:http://${AUTH_SERVICE_HOST:localhost}:8081/api/auth/jwks}") String url) {
        var decoder = NimbusReactiveJwtDecoder.withJwkSetUri(url).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
            JwtValidators.createDefaultWithIssuer("skillbridge"),
            new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains("skillbridge-api"))));
        return decoder;
    }

    @Bean SecurityWebFilterChain gatewayFilter(ServerHttpSecurity http) {
        return http.csrf(ServerHttpSecurity.CsrfSpec::disable)
            .securityContextRepository(NoOpServerSecurityContextRepository.getInstance())
            .authorizeExchange(routes -> routes
                .pathMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .pathMatchers("/socket.io/**").permitAll()
                .pathMatchers(HttpMethod.GET, "/actuator/health", "/api/auth/status", "/api/auth/jwks", "/api/auth/google/config",
                    "/api/courses", "/api/courses/{id}", "/api/courses/{id}/reviews", "/api/categories", "/api/enrollments/status", "/api/certificates/verify/*").permitAll()
                .pathMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login", "/api/auth/google", "/api/auth/refresh", "/api/auth/logout").permitAll()
                .anyExchange().authenticated())
            .oauth2ResourceServer(oauth -> oauth.jwt(org.springframework.security.config.Customizer.withDefaults()))
            .build();
    }
}
