# SkillBridge monorepo starter

## Start everything
Install Docker Desktop (or Docker Engine + Compose v2). From the repository root:

```sh
docker compose up --build
```
Open http://localhost:5173. Gateway is http://localhost:8080. The first build downloads dependencies. To expose the individual service ports and database locally, use `npm run dev` (requires Node) or `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build`.

Stop with `docker compose down`. Do not use `down -v` unless you intend to erase local data.

## Scope
This is a runnable-intended infrastructure starter, not a finished capstone. React displays real status endpoints via Nginx/Vite and Spring Cloud Gateway. Three Spring Boot business services have independent PostgreSQL databases and Flyway initial migrations. Login, JWT, roles, CRUD, enrollment business logic, interservice business calls, certificates and actual dashboards remain to be implemented. Placeholder directories use `.gitkeep`. Three MVC status tests and a Compose smoke test are included; they do not substitute for business API tests.

## Local-only credentials
The SQL initialization script contains disposable development credentials; never deploy this configuration publicly. Change provisioning and secret management before production. Database initialization scripts run only for a fresh volume. No real user records are seeded.

## CI
GitHub Actions build the frontend and backend, run tests and start the Compose stack for smoke testing. No registry publishing or deployment is configured. Commit a generated frontend package-lock.json and switch npm install to npm ci for reproducibility. Maven and Docker were unavailable in the generation environment; builds and integration are not verified there.

## Native development
Start PostgreSQL with `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres`. Install Java 21, Maven and Node 22. In separate terminals run `mvn -f backend/<service>/pom.xml spring-boot:run` for each of the four services, then `cd frontend && npm install && npm run dev`. Stop Docker frontend first to avoid port conflicts.
