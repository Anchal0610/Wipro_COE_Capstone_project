# SkillBridge

SkillBridge is a PostgreSQL-backed enterprise learning capstone. Administrators publish courses and add lessons and assessments. Employees find courses, enroll, complete learning, and download certificates.

## Run locally

Install Docker Desktop or Docker Engine with Compose v2. Copy `.env.example` to `.env`. Set an administrator email and a password of at least 10 characters. Set `NOTIFICATION_INTERNAL_TOKEN` to a long random value to enable notification delivery. Leave these blank to run without a seeded administrator or event delivery.

```sh
docker compose up --build
```

Open [SkillBridge](http://localhost:5173). Public registration creates an employee. The bootstrap creates the configured administrator only when that email does not already exist. For the colored development terminal and 15 sample courses, install Node 22, then run `npm ci` and `npm run dev`. Docker initializes the service databases and the private object bucket. The notification database provisioner also supports existing Compose volumes.

| Service | Host port | Default access |
| --- | ---: | --- |
| Frontend (Nginx) | 5173 | Loopback |
| API Gateway | 8080 | Loopback |
| Auth, Course, Enrollment | 8081–8083 | Compose network, loopback in dev |
| Socket.IO and Storage | 8084–8085 | Compose network, loopback in dev |
| PostgreSQL | 5432 | Compose network, loopback in dev |
| Redis | 6379 | Compose network |
| SeaweedFS S3 API | 9000 | Loopback |

See [setup](docs/setup-guide.md), [testing](docs/testing-guide.md), [local evaluator demo](docs/local-evaluator-demo.md), [architecture](docs/architecture/system-architecture.md), [API map](docs/api/API.md), [requirement coverage](docs/REQUIREMENTS.md), and [verification and gaps](docs/PROGRESS.md).

For a first Windows run, use the [fresh-clone checklist and troubleshooting guide](docs/setup-guide.md#windows-fresh-clone-rehearsal). The startup summary includes the ready time and service addresses. Use `npm run dev -- --no-build` for repeat starts when the images are already built and current.

## Operational commands

```sh
npm run docker:ps
npm run docker:logs
npm run docker:down
```

Named PostgreSQL, Redis, and object-storage volumes retain data after stopping or removing containers. The development S3 endpoint, bucket and credentials can be replaced with an AWS S3-compatible provider. Configure a public signing endpoint only when external presigned URLs are needed.

Use HTTPS and `AUTH_SECURE_COOKIE=true` in deployed environments. Mount a managed PKCS#8 RSA private key as `JWT_PRIVATE_KEY_FILE` in Auth Service for stable JWT signing. Ephemeral keys suit local development and invalidate access tokens on Auth restart. Set managed credentials, a network policy, application URL, storage policies and a backup plan before exposing the project.

## Deploy on Render

See the [Render deployment guide](docs/deployment-render.md) for the Blueprint, required secrets, estimated cost, and post-deployment checks.
