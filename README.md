# SkillBridge monorepo starter

## Start everything
Install Docker Desktop (or Docker Engine + Compose v2). From the repository root:

```sh
docker compose up --build
```
Open http://localhost:5173. Gateway is http://localhost:8080. The first build downloads dependencies. To expose the individual service ports, PostgreSQL, and the direct Socket.IO port locally, use `npm run dev` (requires Node) or `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build`.

Stop with `docker compose down`. Do not use `down -v` unless you intend to erase local data.

## Local infrastructure

- PostgreSQL 16 keeps the three service databases in the `pgdata` volume. Redis 7.4 uses append-only persistence in `redisdata` and stays on the Compose network.
- Socket.IO is available on `/socket.io/` at the frontend origin. Connect with `io()` from `socket.io-client`. Redis provides the Socket.IO adapter. Application events and user authentication can be added when their requirements are defined.
- SeaweedFS stores images and files in a private S3 bucket in the `objectdata` volume. The default bucket is `skillbridge-assets`. Use `http://localhost:8333` from the host or `http://object-storage:8333` from Compose. Configure your S3 client with path-style addressing and region `us-east-1`. Copy `.env.example` to `.env` to override the local bucket and credentials.

Keep S3 credentials in backend services. A future upload endpoint can use the AWS S3 SDK or issue short-lived presigned URLs. When switching providers, configure the new endpoint, bucket, region and credentials, and copy any existing objects. Use the addressing mode required by the replacement provider.

After startup, run `bash scripts/smoke-test.sh` to check the API routes, Redis, Socket.IO, and a private S3 upload and download.

## Scope
This is a runnable-intended infrastructure starter, not a finished capstone. React displays real status endpoints via Nginx/Vite and Spring Cloud Gateway. Three Spring Boot business services have independent PostgreSQL databases and Flyway initial migrations. Login, JWT, roles, CRUD, enrollment business logic, interservice business calls, certificates and actual dashboards remain to be implemented. Placeholder directories use `.gitkeep`. Three MVC status tests and a Compose smoke test are included; they do not substitute for business API tests.

## Local-only credentials
The SQL initialization script contains disposable development credentials; never deploy this configuration publicly. Change provisioning and secret management before production. Database initialization scripts run only for a fresh volume. No real user records are seeded.

## CI
GitHub Actions build the frontend and backend, run tests and start the Compose stack for smoke testing. No registry publishing or deployment is configured. Commit a generated frontend package-lock.json and switch npm install to npm ci for reproducibility. Maven and Docker were unavailable in the generation environment; builds and integration are not verified there.

## Native development
Start PostgreSQL with `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis realtime object-storage`. Install Java 21, Maven and Node 22. In separate terminals run `mvn -f backend/<service>/pom.xml spring-boot:run` for each of the four services, then `cd frontend && npm install && npm run dev`. Stop Docker frontend first to avoid port conflicts.
