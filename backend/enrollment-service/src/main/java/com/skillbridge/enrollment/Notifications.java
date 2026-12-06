package com.skillbridge.enrollment;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
@EnableScheduling
class Notifications {
    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(Notifications.class);
    private final JdbcClient db;
    private final RestClient client;
    private final String token;

    Notifications(JdbcClient db, @Value("${NOTIFICATION_SERVICE_URL:http://${SOCKET_SERVICE_HOST:localhost}:8084}") String url,
                  @Value("${NOTIFICATION_INTERNAL_TOKEN:}") String token) {
        this.db = db;
        this.token = token;
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(2)).build());
        factory.setReadTimeout(Duration.ofSeconds(3));
        client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
    }

    record Event(UUID id, long userId, String event, String message) {}

    void enqueue(long user, String event, String message) {
        db.sql("INSERT INTO notification_outbox(id,user_id,event,message) VALUES (:id,:user,:event,:message)")
            .params(Map.of("id", UUID.randomUUID(), "user", user, "event", event, "message", message)).update();
    }

    @Scheduled(fixedDelay = 5000)
    void deliver() {
        if (token.isBlank()) return;
        var pending = db.sql("SELECT id,user_id,event,message FROM notification_outbox WHERE sent_at IS NULL ORDER BY created_at LIMIT 20")
            .query(Event.class).list();
        for (var event : pending) {
            try {
                client.post().uri("/internal/events").header("X-Internal-Token", token).body(event).retrieve().toBodilessEntity();
            } catch (RestClientException unavailable) {
                LOG.warn("Notification delivery paused ({}); pending events will be retried", unavailable.getClass().getSimpleName());
                return;
            }
            db.sql("UPDATE notification_outbox SET sent_at=now() WHERE id=:id").param("id", event.id()).update();
        }
    }
}
