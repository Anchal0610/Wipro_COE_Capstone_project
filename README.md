<div align="center">

# SkillBridge

**Enterprise Learning & Upskilling Platform — Microservices Capstone**

[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)](https://openjdk.org/)
[![Spring Boot 3.4](https://img.shields.io/badge/Spring%20Boot-3.4-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-skillbridge.outlawed.live-0EA5E9?style=for-the-badge&logo=vercel&logoColor=white)](https://skillbridge.outlawed.live)

**Live Deployment:** [https://skillbridge.outlawed.live](https://skillbridge.outlawed.live)

*Administrators publish courses, modules, assessments, and announcements. Employees enroll, complete lessons, take quizzes, receive real-time Pusher notifications, and download PDF certificates.*

<br />

<img src="docs/screenshots/landing.png" alt="SkillBridge Platform Preview" width="900" />

</div>

---

## Table of Contents

- [Features & Roles](#-features--roles)
- [Demo Catalog Visuals](#-demo-catalog-visuals)
- [System Architecture](#-system-architecture)
- [How Everything Works (From Basics)](#-how-everything-works-from-basics)
- [Project Structure](#-project-structure)
- [Quick Start (Local Development)](#-quick-start-local-development)
- [Environment Variables Reference](#-environment-variables-reference)
- [Deployment (Dokploy & Render)](#-deployment-dokploy--render)
- [Database Backups & VM Migration](#-database-backups--vm-migration)
- [Testing, CI & Troubleshooting](#-testing-ci--troubleshooting)

---

## Features & Roles

| Role | Capabilities |
| :--- | :--- |
| **Employee (Learner)** | Register & sign in, browse/search course catalog, view prerequisites & reviews, enroll/unenroll, complete lessons & assessments, track progress, upload profile photo (ImageKit), receive live notifications (Pusher), download generated PDF certificates |
| **Administrator** | Create & publish courses/modules/lessons, configure prerequisites & assessments, manage user accounts, view enrollment analytics charts, broadcast announcements to all active employees |

---

## Demo Catalog & Visual Assets

SkillBridge seeds 15 courses in development (`SKILLBRIDGE_DEMO_CATALOG=true` in `course-service/DemoCatalog.java`), each paired with local artwork in [`frontend/src/assets/`](frontend/src/assets) via [`CourseThumbnail.jsx`](frontend/src/components/courses/CourseThumbnail.jsx).

### Backend, Databases & Cloud Track
<table>
  <tr>
    <td align="center" width="25%">
      <img src="frontend/src/assets/15.%20Java%20Programming%20Fundamentals.png" width="180" alt="Java Programming Fundamentals" /><br />
      <sub><b>15. Java Programming Fundamentals</b><br/>Core Java 21 OOP, streams &amp; collections</sub>
    </td>
    <td align="center" width="25%">
      <img src="frontend/src/assets/14.%20Spring%20Boot%20Microservices.png" width="180" alt="Spring Boot Microservices" /><br />
      <sub><b>14. Spring Boot Microservices</b><br/>Service boundaries, REST &amp; Spring Cloud Gateway</sub>
    </td>
    <td align="center" width="25%">
      <img src="frontend/src/assets/12.%20PostgreSQL%20Essentials.png" width="180" alt="PostgreSQL Essentials" /><br />
      <sub><b>12. PostgreSQL Essentials</b><br/>Relational modeling, indexes &amp; Flyway migrations</sub>
    </td>
    <td align="center" width="25%">
      <img src="frontend/src/assets/4.%20Redis%20Fundamentals.png" width="180" alt="Redis Fundamentals" /><br />
      <sub><b>4. Redis Fundamentals</b><br/>In-memory caching &amp; pub/sub patterns</sub>
    </td>
  </tr>
</table>

### Frontend, APIs & Testing Track
<table>
  <tr>
    <td align="center" width="25%">
      <img src="frontend/src/assets/13.%20React%20Frontend%20Development.png" width="180" alt="React Frontend Development" /><br />
      <sub><b>13. React Frontend Development</b><br/>React 19, TanStack Query &amp; Vite</sub>
    </td>
    <td align="center" width="25%">
      <img src="frontend/src/assets/9.%20REST%20API%20Development.png" width="180" alt="REST API Development" /><br />
      <sub><b>9. REST API Development</b><br/>HTTP contracts, status codes &amp; OpenAPI</sub>
    </td>
    <td align="center" width="25%">
      <img src="frontend/src/assets/5.%20Software%20Testing%20with%20JUnit.png" width="180" alt="Software Testing with JUnit" /><br />
      <sub><b>5. Software Testing with JUnit</b><br/>Unit, integration &amp; Testcontainers suites</sub>
    </td>
    <td align="center" width="25%">
      <img src="frontend/src/assets/10.%20Git%20and%20GitHub.png" width="180" alt="Git and GitHub" /><br />
      <sub><b>10. Git and GitHub</b><br/>Branching, PR reviews &amp; clean history</sub>
    </td>
  </tr>
</table>

### DevOps, Cloud & Security Track
<table>
  <tr>
    <td align="center" width="25%">
      <img src="frontend/src/assets/11.%20Docker%20for%20Developers.png" width="180" alt="Docker for Developers" /><br />
      <sub><b>11. Docker for Developers</b><br/>Multi-stage builds, Compose &amp; BuildKit cache</sub>
    </td>
    <td align="center" width="25%">
      <img src="frontend/src/assets/7.%20AWS%20Cloud%20Fundamentals.png" width="180" alt="AWS Cloud Fundamentals" /><br />
      <sub><b>7. AWS Cloud Fundamentals</b><br/>Public entrypoints, private networks &amp; storage</sub>
    </td>
    <td align="center" width="25%">
      <img src="frontend/src/assets/CI%20CD%20With%20github%20actions.png" width="180" alt="CI/CD with GitHub Actions" /><br />
      <sub><b>CI/CD with GitHub Actions</b><br/>Automated lint, Prettier, Docker &amp; E2E checks</sub>
    </td>
    <td align="center" width="25%">
      <img src="frontend/src/assets/8.%20Spring%20Security%20and%20JWT.png" width="180" alt="Spring Security and JWT" /><br />
      <sub><b>8. Spring Security &amp; JWT</b><br/>RS256 tokens, JWKS verification &amp; RBAC</sub>
    </td>
  </tr>
</table>

### Web Security & Professional Skills Track
<table>
  <tr>
    <td align="center" width="33%">
      <img src="frontend/src/assets/Web%20Security.png" width="180" alt="Web Security" /><br />
      <sub><b>Web Security</b><br/>CORS, HttpOnly cookies, CSRF &amp; XSS defense</sub>
    </td>
    <td align="center" width="33%">
      <img src="frontend/src/assets/3.%20Agile%20Software%20Development.png" width="180" alt="Agile Software Development" /><br />
      <sub><b>3. Agile Software Development</b><br/>Iterative delivery, sprints &amp; retrospectives</sub>
    </td>
    <td align="center" width="33%">
      <img src="frontend/src/assets/1.%20Corporate%20Communication%20Skills.png" width="180" alt="Corporate Communication Skills" /><br />
      <sub><b>1. Corporate Communication Skills</b><br/>Technical writing &amp; stakeholder updates</sub>
    </td>
  </tr>
</table>

---

## System Architecture

```mermaid
flowchart LR
  User([Browser / Client]) -->|"HTTPS :443 -> :80"| FE["frontend<br/>React 19 + Vite + Nginx"]
  FE -->|"/api/*"| GW["api-gateway :8080<br/>Spring Cloud Gateway"]

  GW --> AUTH["auth-service :8081<br/>JWT · JWKS · Profiles"]
  GW --> COURSE["course-service :8082<br/>Courses · Quizzes · Reviews"]
  GW --> ENROLL["enrollment-service :8083<br/>Progress · PDF Certs"]
  GW --> STOR["storage-service :8085<br/>Node 22 + Express"]
  GW --> RT["realtime :8084<br/>Node 22 + Express"]

  AUTH --> PG[("postgres :5432<br/>auth_db · course_db<br/>enrollment_db · notifications_db")]
  COURSE --> PG
  ENROLL --> PG
  RT --> PG

  STOR -->|"REST Upload / CDN"| IK["ImageKit<br/>Images &amp; PDFs"]
  RT -->|"Trigger Events"| PU["Pusher<br/>private-user-&lt;id&gt;"]
  ENROLL -.->|"Outbox Poller (/internal/events)"| RT
```

### Services & Ports

| Service | Stack | Container Port | Host Port (Dev) | Responsibility |
| :--- | :--- | ---: | ---: | :--- |
| `frontend` | React 19, Vite 6, Tailwind v4, Nginx | `80` | `5173` | Single public entrypoint; serves SPA & proxies `/api/` to `api-gateway:8080` |
| `api-gateway` | Spring Cloud Gateway (Java 21) | `8080` | `8080` | Central API router, CORS enforcement, request size & header sanitization |
| `auth-service` | Spring Boot 3.4 (Java 21) | `8081` | `8081` | Registration, login, RS256 JWT + JWKS endpoint, profile management (`auth_db`) |
| `course-service` | Spring Boot 3.4 (Java 21) | `8082` | `8082` | Catalog, modules, lessons, prerequisites, assessments, reviews (`course_db`) |
| `enrollment-service` | Spring Boot 3.4 (Java 21) | `8083` | `8083` | Enrollments, lesson/quiz completion, PDFBox certificates, notification outbox (`enrollment_db`) |
| `storage-service` | Node 22 + Express | `8085` | `8085` | File signature validation (`PNG`, `JPEG`, `PDF`) + **ImageKit** storage |
| `realtime` | Node 22 + Express | `8084` | `8084` | Notification history (`notifications_db`), announcements, **Pusher** auth & triggers |
| `postgres` | `postgres:16` | `5432` | `5432` | Single Postgres server with 4 isolated databases (`pgdata` volume) |

---

## How Everything Works (From Basics)

If you are opening this repository for the first time, here is how all the pieces fit together:

### 1. Request Lifecycle & Single Public Entrypoint
- Only `frontend` (Nginx on port `80`) needs to be exposed to the internet (or `localhost:5173` locally).
- When the browser requests `/`, Nginx serves the compiled React SPA (`dist/index.html`).
- When the browser requests `/api/...`, Nginx proxies it inside Docker's private network to `http://api-gateway:8080`, which routes it to the target microservice.
- Backend services and PostgreSQL never need public ports in production.

### 2. Authentication (RS256 JWT + JWKS)
```mermaid
sequenceDiagram
  participant B as Browser
  participant GW as api-gateway
  participant A as auth-service
  participant S as Any Backend Service

  B->>GW: POST /api/auth/login
  GW->>A: Forward credentials
  A-->>B: Access JWT (RS256) + HttpOnly Refresh Cookie
  B->>GW: GET /api/courses (Bearer JWT)
  GW->>S: Forward request with JWT
  S->>A: Fetch public key from /api/auth/jwks (cached)
  S-->>B: 200 OK
```
- `auth-service` signs JWTs with an RSA private key and publishes the public key at `/api/auth/jwks`.
- Every other service (`course-service`, `enrollment-service`, `storage-service`, `realtime`) verifies JWTs locally using that JWKS public key — **no per-request auth database lookup needed**.

### 3. Databases & Automatic Migrations (Flyway)
```mermaid
flowchart TB
  PG[("postgres:16 (pgdata volume)")]
  PG --> DB1["auth_db<br/>accounts · profiles · refresh_tokens"]
  PG --> DB2["course_db<br/>courses · modules · lessons · assessments · reviews"]
  PG --> DB3["enrollment_db<br/>enrollments · progress · certificates · notification_outbox"]
  PG --> DB4["notifications_db<br/>notifications · announcements"]
```
- A single `postgres:16` container runs 4 separate databases (`auth_db`, `course_db`, `enrollment_db`, `notifications_db`) — services never share tables or cross-query another service's database.
- The 3 Java services use **Flyway** (`backend/<service>/src/main/resources/db/migration/V1__*.sql`) with `spring.jpa.hibernate.ddl-auto: validate`.
- When you add a new `V<next>__description.sql` file and redeploy, Flyway checks `flyway_schema_history` and runs **only the new migration** without wiping existing data.
- **Rule:** Never edit an already-applied `V1..Vn` SQL file (Flyway will fail startup on checksum mismatch). Always add a new versioned file.

### 4. Real-Time Notifications (Outbox Pattern + Pusher)
- When an employee enrolls or earns a certificate, `enrollment-service` writes a row to `notification_outbox` in Postgres.
- A background scheduler (`Notifications.java`) delivers pending events to `realtime` (`/internal/events`) using `NOTIFICATION_INTERNAL_TOKEN`.
- `realtime` saves the notification in `notifications_db` and triggers `notification:new` on Pusher channel `private-user-<id>`.
- The React frontend subscribes via `pusher-js` (authenticating through `/api/notifications/pusher/auth`) and shows an instant toast + updates the unread badge.

### 5. File & Image Storage (ImageKit)
- Profile photos (`Profile.jsx`), private learning files (`Extras.jsx`), and generated PDF certificates (`Certificates.java`) go through `storage-service` (`/api/storage/files`).
- `storage-service` validates magic bytes (`PNG`, `JPEG`, `PDF`), assigns a scoped key `<userId>-<uuid>`, and uploads to **ImageKit** (`backend/storage-service/provider.js`).
- Profile images load from ImageKit's CDN with on-the-fly resizing (`?tr=w-256,h-256,c-at_max`).

### 6. Fast Docker Builds (Multi-Stage + BuildKit Cache)
- Every Java `Dockerfile` uses a 2-stage build (`maven:3.9-eclipse-temurin-21` → `eclipse-temurin:21-jre` running as non-root `USER 10001`).
- Each Java `Dockerfile` copies **only** root `pom.xml`, its own `pom.xml`, and its own `src/`, with `--mount=type=cache,target=/root/.m2` so Maven dependencies are cached across builds and editing one service never rebuilds the other three.

---

## Project Structure

```text
.
├── AGENTS.md                        # AI & contributor rules + pre-commit checklist
├── docker-compose.yml               # Production & base Compose stack (8 services)
├── docker-compose.dev.yml           # Local dev overrides (access logs + host ports)
├── pom.xml                          # Root Maven parent POM
├── package.json                     # Root dev, lint, format & test scripts
├── .env.example                     # Environment template
├── frontend/                        # React 19 + Vite 6 + Tailwind v4 + Nginx
│   ├── Dockerfile
│   ├── nginx.conf                   # Serves SPA & proxies /api/ -> api-gateway:8080
│   ├── vite.config.js               # Local dev proxy (:5173 -> :8080)
│   └── src/
│       ├── assets/                  # Course artwork PNGs
│       ├── pages/                   # Catalog, Auth, Admin, Employee (Profile, Learning, Extras)
│       └── services/api.js          # Axios client + token refresh
├── backend/
│   ├── api-gateway/                 # Spring Cloud Gateway (:8080)
│   ├── auth-service/                # Auth, JWT/JWKS, profiles (:8081)
│   ├── course-service/              # Catalog, modules, lessons, quizzes (:8082)
│   ├── enrollment-service/          # Enrollments, PDF certificates, outbox (:8083)
│   ├── storage-service/             # Express + ImageKit file service (:8085)
│   └── socketio-service/            # Express + Postgres + Pusher realtime (:8084)
├── infrastructure/docker/postgres/init/ # Initial DB & role creation scripts
├── scripts/
│   ├── dev.mjs                      # Smart incremental Docker launcher + --fast HMR mode
│   ├── business-smoke.mjs           # End-to-end API smoke test
│   └── provision-notifications.sh   # Idempotent notifications_db setup
└── docs/                            # Guides, OpenAPI specs, architecture & screenshots
```

---

## Quick Start (Local Development)

### Prerequisites
- **Docker Desktop** (or Docker Engine + Compose v2)
- **Node.js 22+**

### Setup & Run
```sh
cp .env.example .env
npm ci
```

Fill in your `.env` (ImageKit + Pusher keys, `NOTIFICATION_INTERNAL_TOKEN`, and optional `DEMO_ADMIN_EMAIL` / `DEMO_ADMIN_PASSWORD`), then pick a mode:

| Command | Best For | How It Works |
| :--- | :--- | :--- |
| **`npm run dev:fast`** | **Daily frontend + backend work** | Runs backend services in Docker and Vite locally on `:5173` with **instant (< 100ms) HMR** |
| **`npm run dev`** | **Full Docker testing** | Checks file mtimes and **skips `docker compose build`** for unchanged services |
| **`npm run dev -- --build`** | **Clean image rebuild** | Forces `docker compose build` on all 7 buildable services |

Open **[http://localhost:5173](http://localhost:5173)**.

---

## Environment Variables Reference

| Variable | Required | Description |
| :--- | :---: | :--- |
| `POSTGRES_PASSWORD` | Yes | Password for the `postgres` superuser |
| `PUBLIC_APP_URL` | Yes | Public URL (e.g. `http://localhost:5173` or `https://skillbridge.outlawed.live`) |
| `CORS_ALLOWED_ORIGIN` | Yes | Allowed browser origin matching `PUBLIC_APP_URL` |
| `AUTH_SECURE_COOKIE` | Yes | `false` for local HTTP, **`true`** for production HTTPS |
| `NOTIFICATION_INTERNAL_TOKEN` | Recommended | Shared secret between `enrollment-service` and `realtime` |
| `IMAGEKIT_PUBLIC_KEY` | Yes (uploads) | ImageKit public key |
| `IMAGEKIT_PRIVATE_KEY` | Yes (uploads) | ImageKit private key |
| `IMAGEKIT_URL_ENDPOINT` | Yes (uploads) | ImageKit URL endpoint (e.g. `https://ik.imagekit.io/<your_id>`) |
| `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER` | Yes (realtime) | Pusher app credentials for live notifications |
| `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD` | Optional | Seeds initial `ADMIN` user; if set, **password must be >= 10 characters** |
| `BUILD_NETWORK` | VM only | Set `BUILD_NETWORK=host` on Linux VMs with `systemd-resolved` DNS issues during `docker build` |

---

## Deployment (Dokploy & Render)

- **Dokploy (Docker Compose + Let's Encrypt HTTPS):** See **[docs/deployment-dokploy.md](docs/deployment-dokploy.md)** for full step-by-step instructions:
  - Create a **Compose** service (not Application) pointing to `./docker-compose.yml`.
  - Add Domain on service `frontend` with **Container Port `80`** and **HTTPS ON** (Let's Encrypt).
  - Set `BUILD_NETWORK=host` in Dokploy's Environment tab if your VM hits DNS timeouts during `docker build`.
- **Render:** See **[docs/deployment-render.md](docs/deployment-render.md)**.

---

## Database Backups & VM Migration

Because all 4 databases live inside the `postgres` container's `pgdata` volume:
- Normal redeploys (`docker compose up -d --build --remove-orphans`) **preserve all data**.
- **Never** run `docker compose down -v` in production (`-v` deletes volumes).

To move your database to another VM:
```sh
# 1. Export all 4 databases from the old VM
docker exec <old-postgres-container> pg_dumpall -U postgres > skillbridge_backup.sql

# 2. Restore on the new VM (after deploying Compose with the same .env)
cat skillbridge_backup.sql | docker exec -i <new-postgres-container> psql -U postgres
```

---

## Testing, CI & Troubleshooting

### Pre-Commit Checklist (Required by GitHub Actions)
```sh
npm run format
npx prettier --check 'frontend/src/**/*.{js,jsx,css}' 'backend/socketio-service/*.js' 'backend/storage-service/*.js' 'scripts/*.mjs'
npm run lint
npm --prefix backend/socketio-service test
npm --prefix backend/storage-service test
npm --prefix frontend run build
docker compose -f docker-compose.yml config --quiet
```

### Common Issues
- **`auth-service` exits with code `1` on startup:** Check `DEMO_ADMIN_PASSWORD` / `DEMO_EMPLOYEE_PASSWORD` — if set, they must be **at least 10 characters** and `DEMO_ADMIN_EMAIL` cannot be blank.
- **`NET::ERR_CERT_AUTHORITY_INVALID` on custom domain:** Ensure Dokploy Domain **Container Port** is `80`, **HTTPS** is enabled, ports `80`/`443` are open on the VM, and DNS `A` record points to the VM IP.
- **`Unknown host repo.maven.apache.org` during VM build:** Set `BUILD_NETWORK=host` in your VM/Dokploy `.env`.

---

## Further Reading

- [AI & Contributor Guide](AGENTS.md)
- [Dokploy & Docker Deployment Guide](docs/deployment-dokploy.md)
- [Setup Guide](docs/setup-guide.md) · [Testing Guide](docs/testing-guide.md) · [Evaluator Demo](docs/local-evaluator-demo.md)
- [System Architecture](docs/architecture/system-architecture.md) · [API Map](docs/api/API.md) · [Workflow Diagrams](docs/diagrams/workflows.md)
- [Requirements](docs/REQUIREMENTS.md) · [Delivery & Progress](docs/PROGRESS.md)
