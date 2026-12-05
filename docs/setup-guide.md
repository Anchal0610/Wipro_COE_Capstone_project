# Development setup

1. Start Docker Desktop or a Docker Engine with Compose v2.
2. In the repository root, copy `.env.example` to `.env`. On PowerShell use `Copy-Item .env.example .env`.
3. Set `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD` before the first Auth Service start. Use a password of at least 10 characters. Set `NOTIFICATION_INTERNAL_TOKEN` to a random value shared by Enrollment and Socket.IO. Never commit `.env`.
4. Run `docker compose up --build`. Open http://localhost:5173.
5. For demo courses and the colored startup view, use Node 22 and run `npm ci`, then `npm run dev`.

On Windows, run the commands from the folder containing `docker-compose.yml`. If `docker info` cannot find the engine, open Docker Desktop and wait for it to start. A read-only containerd mount during build export is a Docker engine storage issue. Check free disk space and restart Docker Desktop or WSL before retrying.

Existing PostgreSQL volumes are migrated forward. The Compose provisioning job adds the notification database if necessary. `docker compose down` stops the stack and keeps its volumes.
