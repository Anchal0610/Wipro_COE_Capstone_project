ALTER TABLE users ALTER COLUMN name TYPE varchar(121);
ALTER TABLE users ADD COLUMN first_name varchar(60) NOT NULL DEFAULT '',
                  ADD COLUMN last_name varchar(60) NOT NULL DEFAULT '',
                  ADD COLUMN active boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX users_email_lower ON users (lower(email));
CREATE TABLE refresh_tokens (
    token_hash char(64) PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX refresh_tokens_user ON refresh_tokens(user_id);
