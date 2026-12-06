# Development setup

1. Start Docker Desktop or a Docker Engine with Compose v2.
2. In the repository root, copy `.env.example` to `.env`. On PowerShell use `Copy-Item .env.example .env`.
3. Set `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD` before the first Auth Service start. Use a password of at least 10 characters. Set `NOTIFICATION_INTERNAL_TOKEN` to a random value shared by Enrollment and Socket.IO. Never commit `.env`.
4. Run `docker compose up --build`. Open http://localhost:5173.
5. For demo courses and the colored startup view, use Node 22 and run `npm ci`, then `npm run dev`.

On Windows, run the commands from the folder containing `docker-compose.yml`. If `docker info` cannot find the engine, open Docker Desktop and wait for it to start. A read-only containerd mount during build export is a Docker engine storage issue. Check free disk space and restart Docker Desktop or WSL before retrying.

Existing PostgreSQL volumes are migrated forward. The Compose provisioning job adds the notification database if necessary. `docker compose down` stops the stack and keeps its volumes.

## Windows fresh-clone rehearsal

Run PowerShell on Windows in the local checkout. With Docker Desktop running Linux containers:

```powershell
Get-Location
docker info --format '{{.ServerVersion}}'
docker compose version
docker compose -f docker-compose.yml -f docker-compose.dev.yml config -q
npm ci
npm run dev
```

Use the frontend URL in **Running services at startup**. Open the Auth status endpoint, register a new learner, and open **Catalog**. Look for `GET /api/courses` and its status on the frontend, gateway, and Course service log lines. Use Vite or Nginx access logs for frontend requests. The request log formats omit query strings, headers, and bodies. Share only the relevant log lines and keep credentials and tokens out of screenshots.

Record **SkillBridge ready in … s** for the first start. Stop with Ctrl+C, then time the repeat start with the same images:

```powershell
npm run dev -- --no-build
```

Use the normal `npm run dev` after changes to Dockerfiles, container dependencies, or application source that needs a new image.

## Frontend hot reload

With the Compose backend running, start Vite in a second PowerShell terminal. Leave port 5173 with the Compose frontend and use a separate port for Vite:

```powershell
$env:GATEWAY_URL = 'http://127.0.0.1:8080'
npm --prefix frontend ci
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Open `http://localhost:5174/courses` and temporarily edit the catalog heading in `frontend/src/pages/Catalog.jsx`. Confirm the heading updates in the browser, then revert the edit. Frontend API requests stay same-origin through Vite's proxy and reach the Compose gateway. If you configured a different gateway host port, use that port in `GATEWAY_URL`.

## Troubleshooting local startup

| Symptom | Check and recovery |
| --- | --- |
| `no configuration file provided` or npm cannot find `package.json` | Run `Get-Location` and open the clone's root containing `docker-compose.yml` and `package.json`. |
| Docker CLI missing or daemon unreachable | Install Docker Desktop if needed, restart the terminal, and wait for the Linux engine. Retry `docker info` before restarting the stack. |
| Port already allocated or address already in use | Use the port from Docker's error. Run `Get-NetTCPConnection -LocalPort 5173 -State Listen` with that port. Stop the known conflicting app or select an unused port in `.env`. When changing the frontend port, also update local `PUBLIC_APP_URL` and `CORS_ALLOWED_ORIGIN`. |
| No space left on device or read-only containerd mount | Check free space on the Docker Desktop disk and retry after the engine is healthy. Keep the Compose volumes that hold team data. |

## Service paths

```mermaid
flowchart LR
    Browser -->|Catalog and file HTTP| Frontend["Nginx or Vite"]
    Frontend --> Gateway["API Gateway"]
    Gateway -->|Catalog| Course["Course service"]
    Course -->|Catalog SQL| CourseDB["Course PostgreSQL"]
    Browser -->|Socket.IO| Frontend
    Gateway -->|Socket.IO and notifications| Realtime["Realtime service"]
    Realtime <-->|Socket.IO adapter| Redis
    Realtime -->|Notification history| NotificationsDB["Notifications PostgreSQL"]
    Gateway -->|Private file upload| Storage["Storage service"]
    Storage -->|S3 write or read| Bucket["Private SeaweedFS bucket"]
```

## Team sign-off

Anchal runs the fresh-clone checklist first and helps each teammate repeat it. Each person records their OS and Compose version, first and repeat startup timings, and one catalog request they found in the logs.

| Teammate | Local confirmation |
| --- | --- |
| Anchal | Pending device evidence |
| Ayushman Goswami | Pending device evidence |
| Ayush Kumar Jha | Pending device evidence |
| Ayush Goyanka | Pending device evidence |
