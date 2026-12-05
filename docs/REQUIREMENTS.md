# Requirement traceability

The original Wipro spreadsheet was unavailable. This matrix uses the mandatory requirements in the supplied capstone brief.

| Requirement | Implementation or evidence |
| --- | --- |
| React with routing | React Router public, employee, and admin screens. Chromium tests |
| Java, Spring Boot, multiple services | Maven Java 21 reactor with Auth, Course, Enrollment and Gateway |
| PostgreSQL and ORM | Service-owned databases, forward Flyway migrations, JPA in Auth and Course, explicit JDBC for capacity and outbox |
| REST registration, login and two roles | Auth Service, JWT enforcement at the gateway and business services, integration smoke test |
| Course CRUD and search | Course Service, draft/publish/archive lifecycle, filters, prerequisites, modules and reviews |
| Enrollment and service communication | REST validation, database serialization, duplicate and concurrent-capacity tests |
| Meaningful backend API checks | PostgreSQL-backed business smoke checks for identity, catalog, enrollment, quiz, PDF, files and notifications |
| Assessments and certificates | Server-side grading, persisted attempts, eligibility, owner download, and public verification |
| Secure files | Private S3 provider, owner checks, size and signature validation, integration smoke round trip |
| Real-time notifications | JWT-authenticated Socket.IO, Redis adapter, transactional outbox, PostgreSQL history, Chromium toast |
| Documentation and demonstration | Setup, architecture, API, Postman, screenshot, report and browser demonstration |
| All-Docker startup and hosted CI | Compose configuration and workflows present. See verification limits in PROGRESS.md |
