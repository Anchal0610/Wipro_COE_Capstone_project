# Dokploy & Docker Deployment Guide

This guide documents SkillBridge's Docker Compose architecture, Dokploy deployment setup, database persistence & Flyway migrations, and build strategy comparisons.

---

## 1. Docker & Service Architecture

SkillBridge runs as a multi-container **Docker Compose** stack defined in `docker-compose.yml`:

| Service | Tech / Image | Internal Port | Role |
| :--- | :--- | :--- | :--- |
| `frontend` | React + Vite → `nginx:alpine` | `80` | Single public entrypoint; serves UI & proxies `/api/` to `api-gateway:8080` |
| `api-gateway` | Spring Cloud Gateway (Java 21) | `8080` | Routes `/api/**` to backend microservices & enforces CORS/headers |
| `auth-service` | Spring Boot 3.4 (Java 21) | `8081` | Authentication, JWT/JWKS, user profiles (`auth_db`) |
| `course-service` | Spring Boot 3.4 (Java 21) | `8082` | Catalog, modules, lessons, assessments, reviews (`course_db`) |
| `enrollment-service` | Spring Boot 3.4 (Java 21) | `8083` | Enrollments, progress, certificates, notification outbox (`enrollment_db`) |
| `storage-service` | Node 22 + Express | `8085` | File & image uploads/downloads backed by **ImageKit** |
| `realtime` | Node 22 + Express | `8084` | Notification REST API (`notifications_db`) + real-time push via **Pusher** |
| `postgres` | `postgres:16` | `5432` | Shared Postgres instance hosting all 4 databases (`pgdata` volume) |
| `notifications-db-init` | `postgres:16` (one-shot) | — | Initializes `notifications_db` on first boot and exits (`0`) |

### Key Dockerfile Optimizations
- **Multi-stage builds:** Java services build in `maven:3.9-eclipse-temurin-21` and copy only `app.jar` into `eclipse-temurin:21-jre` (non-root `USER 10001`). The frontend builds in `node:22-alpine` and copies only `/app/dist` into `nginx:alpine`.
- **Isolated build contexts:** Each Java `Dockerfile` copies only root `pom.xml`, its own `pom.xml`, and its own `src/`, so editing one service does not invalidate the cache of the other three.
- **BuildKit cache mounts:** `--mount=type=cache,target=/root/.m2` (Maven) and `--mount=type=cache,target=/root/.npm` (npm) persist downloaded dependencies across builds.
- **Host-network builds (`BUILD_NETWORK=host`):** `docker-compose.yml` uses `network: ${BUILD_NETWORK:-default}` under `build:`. Leave unset in CI/local; set `BUILD_NETWORK=host` in Dokploy's `.env` if your VM has `systemd-resolved` (`127.0.0.53`) DNS issues inside build containers.

---

## 2. Deploying on Dokploy

### Use Compose (not Application)
Dokploy **Application** expects a single root `Dockerfile` (which fails with `open Dockerfile: no such file or directory`). Always create a **Compose** service:

1. In your Dokploy Project, click **Create Service → Compose**.
2. Under **Provider → GitHub**, connect your repository and branch `main`.
3. Set **Compose Path** to `./docker-compose.yml`.

### Domain & HTTPS Setup
In **Domains → Add Domain**:
- **Service Name:** `frontend`
- **Host:** `skillbridge.outlawed.live` (your domain, with DNS `A` record pointing to the VM IP)
- **Path / Internal Path:** `/`
- **Strip Path:** `OFF`
- **Container Port:** **`80`** *(Traefik connects to the `frontend` container over the internal Docker network on Nginx port `80`, not the host port `5173`)*
- **HTTPS:** **`ON`** → **Let's Encrypt** *(required when `AUTH_SECURE_COOKIE=true`)*

### Production Environment Variables (`.env`)
Paste these into Dokploy's **Environment** tab:

```env
POSTGRES_PASSWORD=<strong-postgres-password>

PUBLIC_APP_URL=https://skillbridge.outlawed.live
CORS_ALLOWED_ORIGIN=https://skillbridge.outlawed.live
AUTH_SECURE_COOKIE=true

NOTIFICATION_INTERNAL_TOKEN=<random-secret-token>

IMAGEKIT_PUBLIC_KEY=<your-imagekit-public-key>
IMAGEKIT_PRIVATE_KEY=<your-imagekit-private-key>
IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/<your-imagekit-id>
IMAGEKIT_FOLDER=/skillbridge
MAX_UPLOAD_BYTES=8388608

PUSHER_APP_ID=<your-pusher-app-id>
PUSHER_KEY=<your-pusher-key>
PUSHER_SECRET=<your-pusher-secret>
PUSHER_CLUSTER=ap2

# Optional: both must be set and password >= 10 characters
DEMO_ADMIN_EMAIL=admin@skillbridge.outlawed.live
DEMO_ADMIN_PASSWORD=<10+-char-password>

JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0 -Xms128m -Xmx512m
```

> **Note on `DEMO_ADMIN_*`:** `AdminBootstrap.java` enforces that if either `DEMO_ADMIN_EMAIL` or `DEMO_ADMIN_PASSWORD` is non-blank, both must be set and the password must be at least **10 characters** long (otherwise `auth-service` exits with code `1`).

### Fast Redeploys
- Click **Deploy** (not **Rebuild**) for normal code pushes — Docker Compose reuses BuildKit layer and `/root/.m2` / `/root/.npm` caches.

---

## 3. Database Persistence, Migrations & Shifting VMs

### Persistence Across Redeploys
- Postgres stores data in the named volume `pgdata:/var/lib/postgresql/data`.
- Normal Dokploy deployments (`docker compose up -d --build --remove-orphans`) preserve `pgdata`.
- **Never** run `docker compose down -v` or delete the Compose service/volume if you want to keep data.

### Automatic Schema Migrations (Flyway)
- `auth-service`, `course-service`, and `enrollment-service` use **Flyway** (`src/main/resources/db/migration/V1__*.sql`, ...) with `spring.jpa.hibernate.ddl-auto: validate`.
- Pushing a new `V<next>__description.sql` file and clicking **Deploy** runs **only** the new migration against the existing database without dropping data.
- **Rule:** Never edit an already-applied `V1..Vn` migration file (Flyway validates checksums in `flyway_schema_history`). Always add a new versioned file.
- `realtime` (`notifications_db`) uses idempotent `CREATE TABLE IF NOT EXISTS` statements on startup.

### Migrating to Another VM
1. **Export from old VM:**
   ```bash
   docker ps --filter name=postgres
   docker exec <old-postgres-container> pg_dumpall -U postgres > skillbridge_backup.sql
   ```
2. **Deploy** the Compose stack on the new VM with the same `.env`.
3. **Restore on new VM:**
   ```bash
   cat skillbridge_backup.sql | docker exec -i <new-postgres-container> psql -U postgres
   ```
4. **Redeploy** in Dokploy and point your DNS `A` record to the new VM IP.

---

## 4. Build Types Comparison (Docker vs. Buildpacks)

| Build Type | How It Works | Fits Multi-Service Compose? |
| :--- | :--- | :--- |
| **`Dockerfile`** | Explicit build & runtime stages, full control, BuildKit cache mounts | **Yes** (used by SkillBridge) |
| **`Railpack` / `Nixpacks`** | Auto-detects a single language at repo root and builds 1 container | No (single-container Application only) |
| **`Paketo` / `Heroku` Buildpacks** | Standardized Cloud Native Buildpacks (`detect` → `build` → `export`) for 1 app | No (single-container Application only) |
| **`Static`** | Serves static HTML/CSS/JS directly with Nginx | No (frontend-only) |
