# SkillBridge implementation plan

The existing checkout has three independent PostgreSQL-backed Spring services, a gateway, a React status page and Redis, Socket.IO and S3-compatible infrastructure. Existing Flyway migrations and startup logging are the baseline.

1. Preserve service boundaries and use forward-only database migrations.
2. Establish employee registration, configurable administrator bootstrap, short-lived RSA JWTs and refresh-token rotation.
3. Implement administrator course publishing and employee catalog search.
4. Call Course Service from Enrollment Service and serialize capacity decisions per course in PostgreSQL.
5. Connect React routes to real APIs and verify the full administrator-to-employee workflow.
6. Expand learning content, assessment, certificate, storage, notification and reporting workflows.
7. Verify Docker, CI and delivery materials. Record evidenced coverage in REQUIREMENTS.md.
