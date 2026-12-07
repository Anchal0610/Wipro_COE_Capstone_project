# SkillBridge project documentation

SkillBridge is an enterprise learning platform built as a microservices capstone. Administrators publish training courses and assess learner progress. Employees discover courses, enroll, complete lessons and assessments, and earn PDF certificates that can be verified by a public link.

## What users can do

| Role | Main workflows |
| --- | --- |
| Employee | Register, browse and filter the catalog, review prerequisites and ratings, enroll, resume lessons, submit assessments and reviews, and download certificates. |
| Administrator | Manage users and courses, configure prerequisites and assessments, publish or archive courses, review enrollment analytics, and send announcements. |
| Visitor | Browse published courses and verify certificates using their public verification links. |

## Architecture

```mermaid
flowchart LR
    Browser --> UI["React frontend"]
    UI --> Gateway["Spring Cloud Gateway"]
    Gateway --> Auth["Auth"]
    Gateway --> Course["Course"]
    Gateway --> Enrollment["Enrollment"]
    Gateway --> Realtime["Realtime"]
    Gateway --> Storage["Storage"]
    Auth --> DB["PostgreSQL"]
    Course --> DB
    Enrollment --> DB
    Enrollment -->|Notification events| Realtime
    Realtime --> DB
    Realtime --> Pusher
    Pusher --> Browser
    Storage --> ImageKit
```

- **Frontend** uses React, Vite, Tailwind CSS, and TanStack Query. Nginx serves the containerized build and forwards API calls to the gateway.
- **Gateway and Java services** use Java 21, Spring Boot, and Spring Cloud Gateway. Auth handles accounts and JWTs. Course owns the catalog, lessons, assessments, and reviews. Enrollment owns seats, progress, assessment attempts, and certificates.
- **Data and integrations** use PostgreSQL 16 with separate databases for Auth, Course, Enrollment, and notification history. Flyway manages the Java service schemas. The Node.js services use Pusher for live notifications and ImageKit for file storage.

The [system architecture](docs/architecture/system-architecture.md), [API map](docs/api/API.md), and [backend query audit](docs/backend-query-audit.md) cover request paths, permissions, and database behavior in more detail.

## Run locally

1. Install Node.js 22 and start Docker Desktop or Docker Engine with Compose v2. Open a terminal in the repository root.
2. Copy `.env.example` to `.env`. On macOS or Linux use `cp .env.example .env`. On PowerShell use `Copy-Item .env.example .env`.
3. To bootstrap an admin on first startup, set `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD` together. Use a password of at least 10 characters. Add the `IMAGEKIT_*` settings for uploads and the `PUSHER_*` settings plus `NOTIFICATION_INTERNAL_TOKEN` for notification delivery. Keep your local `.env` out of Git.
4. Install the development dependencies and start the app.

   ```sh
   npm ci
   npm run dev
   ```

5. Open [SkillBridge](http://localhost:5173) or use the frontend URL printed at startup. Check [Auth status](http://localhost:5173/api/auth/status), then register a learner and open the catalog.

Use `npm run dev:fast` for frontend edits with Vite hot reload. Use `npm run dev -- --build` when you need to force an image rebuild. See the [README quick start](README.md#quick-start-local-development) and [setup guide](docs/setup-guide.md) for environment settings and troubleshooting.

## Test and demonstrate

| Check | Command |
| --- | --- |
| Validate Compose configuration | `docker compose config -q` |
| Java backend verification | `mvn -B verify` |
| Frontend unit tests | `npm --prefix frontend test` |
| API integration against a running local stack | `npm run test:integration` |
| Browser tests against a running local stack | `npx playwright install chromium` then `npm run test:e2e` |

Install service-level npm dependencies before running frontend or Node.js tests. Export your local demo administrator credentials in the test terminal when running administrator scenarios. The tests create disposable records, so use a development or CI database. See the [testing guide](docs/testing-guide.md) for provider-dependent checks.

For the evaluator demo, sign in as the admin and publish a course with a lesson and assessment. In a separate learner session, find the course, enroll, complete the lesson, pass the assessment, then download and verify the certificate. The [local evaluator walkthrough](docs/local-evaluator-demo.md) includes sample data and a test matrix.

## Repository layout

| Path | Purpose |
| --- | --- |
| `frontend/` | React app, assets, and browser and frontend unit tests |
| `backend/` | Gateway, Java domain services, and Node.js integration services |
| `infrastructure/` | Database and container setup files |
| `scripts/` | Development launcher and integration smoke checks |
| `docs/` | Setup, API, architecture, testing, and deployment guides |

For Docker Compose hosting, see the [Dokploy deployment guide](docs/deployment-dokploy.md).
