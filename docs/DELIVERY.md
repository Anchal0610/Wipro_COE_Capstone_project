# SkillBridge delivery

## Repository layout

```text
backend/
  api-gateway/         Reactive HTTP and WebSocket routing and authentication
  auth-service/        Users, RSA JWTs, refresh rotation, profiles and login audit
  course-service/      Catalog, reviews, lessons, prerequisites and quiz definitions
  enrollment-service/ Seats, progress, grading attempts, certificates and outbox
  socketio-service/    Authenticated sockets, history and announcements
  storage-service/     Owner-scoped private S3 objects
frontend/
  src/                 React routes, forms, dashboards and API client
  tests/               Browser workflows and component tests
infrastructure/
  docker/postgres/init/ Service-owned database provisioning
scripts/               Startup orchestration, provisioning and end-to-end API smoke checks
docs/
  api/                 Route map
  architecture/        Service and database design
  diagrams/            Sequence and use-case diagrams
  postman/             Collection and empty local credentials template
  project-report/      Capstone report and evaluator demo
  screenshots/         Browser-captured landing page
.github/workflows/     Build, test, Docker and quality workflows
```

Read [setup](setup-guide.md) for startup and demo administrator initialization. [Progress](PROGRESS.md) records tested behavior, container status and remaining gaps.

## Changed files

The following list compares the worktree with the infrastructure baseline.

```text
M	.env.example
M	.github/workflows/backend-ci.yml
M	.github/workflows/code-quality.yml
M	.github/workflows/docker-build.yml
M	.github/workflows/frontend-ci.yml
A	.github/workflows/node-services-ci.yml
M	.gitignore
M	README.md
M	backend/api-gateway/pom.xml
A	backend/api-gateway/src/main/java/com/skillbridge/gateway/CorrelationIdFilter.java
A	backend/api-gateway/src/main/java/com/skillbridge/gateway/GatewaySecurity.java
M	backend/api-gateway/src/main/resources/application.yml
M	backend/auth-service/pom.xml
A	backend/auth-service/src/main/java/com/skillbridge/auth/Account.java
A	backend/auth-service/src/main/java/com/skillbridge/auth/Accounts.java
A	backend/auth-service/src/main/java/com/skillbridge/auth/AdminBootstrap.java
A	backend/auth-service/src/main/java/com/skillbridge/auth/AuthAudit.java
A	backend/auth-service/src/main/java/com/skillbridge/auth/AuthController.java
A	backend/auth-service/src/main/java/com/skillbridge/auth/AuthSecurity.java
A	backend/auth-service/src/main/java/com/skillbridge/auth/ProfileImages.java
M	backend/auth-service/src/main/resources/application.yml
A	backend/auth-service/src/main/resources/db/migration/V2__identity.sql
A	backend/auth-service/src/main/resources/db/migration/V3__security_audit.sql
A	backend/auth-service/src/main/resources/db/migration/V4__profile.sql
A	backend/auth-service/src/main/resources/db/migration/V5__profile_images.sql
A	backend/auth-service/src/test/java/com/skillbridge/auth/IdentityContainerTest.java
M	backend/course-service/pom.xml
A	backend/course-service/src/main/java/com/skillbridge/course/ApiSecurity.java
A	backend/course-service/src/main/java/com/skillbridge/course/AssessmentController.java
A	backend/course-service/src/main/java/com/skillbridge/course/CatalogController.java
A	backend/course-service/src/main/java/com/skillbridge/course/ContentController.java
A	backend/course-service/src/main/java/com/skillbridge/course/Course.java
A	backend/course-service/src/main/java/com/skillbridge/course/Courses.java
A	backend/course-service/src/main/java/com/skillbridge/course/DemoCatalog.java
A	backend/course-service/src/main/java/com/skillbridge/course/ReviewController.java
M	backend/course-service/src/main/resources/application.yml
A	backend/course-service/src/main/resources/db/migration/V2__catalog.sql
A	backend/course-service/src/main/resources/db/migration/V3__assessments.sql
A	backend/course-service/src/main/resources/db/migration/V4__reviews.sql
A	backend/course-service/src/main/resources/db/migration/V5__prerequisites.sql
M	backend/enrollment-service/pom.xml
A	backend/enrollment-service/src/main/java/com/skillbridge/enrollment/ApiSecurity.java
A	backend/enrollment-service/src/main/java/com/skillbridge/enrollment/Certificates.java
A	backend/enrollment-service/src/main/java/com/skillbridge/enrollment/CourseClient.java
A	backend/enrollment-service/src/main/java/com/skillbridge/enrollment/EnrollmentController.java
A	backend/enrollment-service/src/main/java/com/skillbridge/enrollment/Notifications.java
M	backend/enrollment-service/src/main/resources/application.yml
A	backend/enrollment-service/src/main/resources/db/migration/V2__learning.sql
A	backend/enrollment-service/src/main/resources/db/migration/V3__assessments_certificates.sql
A	backend/enrollment-service/src/main/resources/db/migration/V4__certificate_storage.sql
R100	infrastructure/realtime/.dockerignore	backend/socketio-service/.dockerignore
R073	infrastructure/realtime/Dockerfile	backend/socketio-service/Dockerfile
A	backend/socketio-service/package-lock.json
R059	infrastructure/realtime/package.json	backend/socketio-service/package.json
A	backend/socketio-service/policy.js
A	backend/socketio-service/policy.test.js
A	backend/socketio-service/server.js
A	backend/storage-service/.dockerignore
A	backend/storage-service/Dockerfile
A	backend/storage-service/file-policy.js
A	backend/storage-service/file-policy.test.js
A	backend/storage-service/package-lock.json
A	backend/storage-service/package.json
A	backend/storage-service/provider.js
A	backend/storage-service/server.js
M	docker-compose.dev.yml
M	docker-compose.yml
A	docs/DELIVERY.md
A	docs/IMPLEMENTATION_PLAN.md
A	docs/PROGRESS.md
A	docs/REQUIREMENTS.md
A	docs/api/API.md
M	docs/api/auth-api.md
M	docs/api/course-api.md
M	docs/api/enrollment-api.md
M	docs/architecture/database-design.md
M	docs/architecture/system-architecture.md
A	docs/diagrams/workflows.md
A	docs/postman/Local.postman_environment.json
A	docs/postman/SkillBridge.postman_collection.json
A	docs/project-report/DEMO.md
A	docs/project-report/REPORT.md
A	docs/screenshots/landing.png
M	docs/setup-guide.md
M	docs/testing-guide.md
M	frontend/Dockerfile
M	frontend/nginx.conf
A	frontend/package-lock.json
M	frontend/package.json
M	frontend/src/App.jsx
A	frontend/src/components/common/QueryState.jsx
A	frontend/src/context/Session.jsx
M	frontend/src/index.css
M	frontend/src/main.jsx
A	frontend/src/pages/Catalog.jsx
A	frontend/src/pages/admin/Admin.jsx
A	frontend/src/pages/admin/EnrollmentChart.jsx
A	frontend/src/pages/auth/AccountForm.jsx
A	frontend/src/pages/employee/Extras.jsx
A	frontend/src/pages/employee/Learning.jsx
A	frontend/src/pages/employee/Profile.jsx
M	frontend/src/services/api.js
A	frontend/tests/core.spec.js
A	frontend/tests/unit/account.test.jsx
M	frontend/vite.config.js
M	infrastructure/docker/postgres/init/01-create-databases.sql
D	infrastructure/realtime/package-lock.json
D	infrastructure/realtime/server.js
M	package-lock.json
M	package.json
A	playwright.config.mjs
A	scripts/business-smoke.mjs
M	scripts/dev.mjs
A	scripts/provision-notifications.sh
M	scripts/smoke-test.sh
```
