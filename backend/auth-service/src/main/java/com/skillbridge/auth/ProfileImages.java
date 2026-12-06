package com.skillbridge.auth;

import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@Component
class ProfileImages {
    private final RestClient storage;

    ProfileImages(@Value("${STORAGE_SERVICE_URL:http://${STORAGE_SERVICE_HOST:localhost}:8085}") String url) {
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(2)).build());
        factory.setReadTimeout(Duration.ofSeconds(4));
        storage = RestClient.builder().baseUrl(url).requestFactory(factory).build();
    }

    record Metadata(String type) {}

    void validate(String key, Jwt jwt) {
        if (!key.startsWith(jwt.getSubject() + "-") || !key.matches("[0-9]+-[0-9a-f-]{36}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select an image you uploaded");
        }
        Metadata metadata;
        try {
            metadata = storage.get().uri("/api/storage/files/{key}/metadata", key)
                .headers(headers -> headers.setBearerAuth(jwt.getTokenValue())).retrieve().body(Metadata.class);
        } catch (RestClientException unavailable) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The image could not be verified");
        }
        if (metadata == null || !("image/png".equals(metadata.type()) || "image/jpeg".equals(metadata.type()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Profile images must be PNG or JPEG");
        }
    }
}
