package com.skillbridge.auth;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class AuthAudit {
    private final JdbcClient db;

    AuthAudit(JdbcClient db) {
        this.db = db;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    void countAttempt(String digest) {
        int attempts = db.sql("""
            INSERT INTO login_throttle(email_digest,attempts) VALUES (:digest,1)
            ON CONFLICT (email_digest) DO UPDATE SET
              attempts=CASE WHEN login_throttle.starts_at < now()-interval '15 minutes' THEN 1
                ELSE least(login_throttle.attempts+1, 1000) END,
              starts_at=CASE WHEN login_throttle.starts_at < now()-interval '15 minutes' THEN now()
                ELSE login_throttle.starts_at END
            RETURNING attempts
            """).param("digest", digest).query(Integer.class).single();
        if (attempts > 12) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Try again after 15 minutes");
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    void record(Long user, String action) {
        db.sql("INSERT INTO auth_audit(user_id,action) VALUES (:id,:action)")
            .param("id", user).param("action", action).update();
    }
}
