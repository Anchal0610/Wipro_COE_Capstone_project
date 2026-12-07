# SkillBridge — AI Assistant & Contributor Guide

## 1. Repository & Service Structure

SkillBridge is a containerized microservices application orchestrated with `docker-compose.yml`:

| Path | Service Name | Stack | Port | Database / External |
| :--- | :--- | :--- | :--- | :--- |
| `frontend/` | `frontend` | React 19, Vite 6, Tailwind v4, Nginx | `80` (host `5173`) | Proxies `/api/` → `api-gateway:8080` |
| `backend/api-gateway/` | `api-gateway` | Spring Cloud Gateway (Java 21) | `8080` | Routes `/api/**` to backend services |
| `backend/auth-service/` | `auth-service` | Spring Boot 3.4 (Java 21) | `8081` | Postgres `auth_db` (Flyway) |
| `backend/course-service/` | `course-service` | Spring Boot 3.4 (Java 21) | `8082` | Postgres `course_db` (Flyway) |
| `backend/enrollment-service/` | `enrollment-service` | Spring Boot 3.4 (Java 21) | `8083` | Postgres `enrollment_db` (Flyway) |
| `backend/storage-service/` | `storage-service` | Node 22 + Express | `8085` | **ImageKit** (`IMAGEKIT_*`) |
| `backend/socketio-service/` | `realtime` | Node 22 + Express | `8084` | Postgres `notifications_db` + **Pusher** (`PUSHER_*`) |
| `infrastructure/docker/postgres/init/` | `postgres` | `postgres:16` | `5432` | `pgdata` volume (4 DBs) |
| `scripts/` | — | Node ESM (`dev.mjs`, `business-smoke.mjs`, `provision-notifications.sh`) | — | Local dev & smoke tooling |
| `docs/` | — | Markdown guides, OpenAPI specs, architecture diagrams | — | See `docs/deployment-dokploy.md` |

### Key Architecture Conventions
- **Single public entrypoint:** Only `frontend` (Nginx on container port `80`) is exposed publicly. All backend services and Postgres communicate over the private Docker Compose network.
- **ImageKit (`storage-service`):** All file/image uploads (`POST /api/storage/files`), metadata, downloads, and deletions go through `backend/storage-service/provider.js` using ImageKit REST APIs. File keys follow `<userId>-<uuid>`.
- **Pusher (`realtime` + `frontend`):** Real-time notifications use Pusher (`private-user-<id>` channels) via `backend/socketio-service/server.js` (`/api/notifications/pusher/config`, `/api/notifications/pusher/auth`) and `pusher-js` in `frontend/src/pages/employee/Extras.jsx`. Do not reintroduce local Socket.IO or Redis.
- **Bootstrap validation:** In `backend/auth-service/.../AdminBootstrap.java`, if `DEMO_ADMIN_EMAIL` or `DEMO_ADMIN_PASSWORD` is set, **both** must be non-blank and the password must be **at least 10 characters** (same for `DEMO_EMPLOYEE_PASSWORD`).

---

## 2. Database & Flyway Migration Rules

- Java services (`auth-service`, `course-service`, `enrollment-service`) use **Flyway** (`src/main/resources/db/migration/V1__*.sql`, ...) with `spring.jpa.hibernate.ddl-auto: validate`.
- **Never edit an already-applied `V1..Vn` SQL migration file.** Flyway validates checksums in `flyway_schema_history` and will fail startup on mismatch. Always create a new `V<next>__description.sql` file.
- `realtime` (`notifications_db`) initializes tables idempotently in `backend/socketio-service/server.js` via `CREATE TABLE IF NOT EXISTS`.

---

## 3. Docker & Build Rules

- Keep Java `Dockerfile`s isolated: copy only root `pom.xml` and that service's `pom.xml` + `src/` (never `COPY backend backend`, which invalidates all 4 Java services on any edit).
- Preserve BuildKit cache mounts (`--mount=type=cache,target=/root/.m2` and `/root/.npm`) and `network: ${BUILD_NETWORK:-default}` under `build:` in `docker-compose.yml` (set `BUILD_NETWORK=host` on VMs with `systemd-resolved` DNS issues; default keeps GitHub Actions CI working).
- Local dev commands:
  - `npm run dev:fast` — backend in Docker + local Vite HMR on `:5173`.
  - `npm run dev` — full Docker Compose with smart mtime-based incremental builds (`--build` to force).

---

## 4. Pre-Commit Checklist (Run Before Every Commit/Push)

GitHub Actions (`.github/workflows/code-quality.yml`) will fail if formatting or lint checks fail. Always run:

1. **Format & verify Prettier** (required by CI):
   ```bash
   npm run format
   npx prettier --check 'frontend/src/**/*.{js,jsx,css}' 'backend/socketio-service/*.js' 'backend/storage-service/*.js' 'scripts/*.mjs'
   ```
2. **Lint JS files:**
   ```bash
   npm run lint
   ```
3. **Run relevant tests / builds for what you changed:**
   - Realtime / Storage: `npm --prefix backend/socketio-service test` and `npm --prefix backend/storage-service test`
   - Frontend: `npm --prefix frontend run build` (and `npm --prefix frontend test` if unit tests exist/changed)
   - Java backend: `mvn -B verify` (or `mvn -B -pl backend/<service> test`)
   - Compose changes: `docker compose -f docker-compose.yml config --quiet`
4. **Secrets check:** Never commit `.env` or real credentials (`IMAGEKIT_PRIVATE_KEY`, `PUSHER_SECRET`, `POSTGRES_PASSWORD`, `NOTIFICATION_INTERNAL_TOKEN`). Put placeholders only in `.env.example`.
