# Deploy SkillBridge on Render

The public frontend serves React from Nginx and forwards `/api` and `/socket.io` over the private network to the existing Spring gateway. Auth, Course, Enrollment, Realtime and Storage run on that network in Singapore. The Blueprint provisions one Render Postgres instance per service that owns relational data (Auth, Course, Enrollment and Realtime) and a Redis-compatible Render Key Value instance for Realtime. Storage uses a private bucket from a compatible S3 provider. The services keep their API routes, migrations and Dockerfiles. Local Docker Compose continues to supply its own dependencies.

## Create the deployment

1. Review the Blueprint in `render.yaml`, then make it available on `main` in GitHub. In Render, choose **New → Blueprint**, connect `Anchal0610/Wipro_COE_Capstone_project`, and select `main`.
2. Create a private S3-compatible bucket. Create credentials scoped to that bucket with the object operations needed for uploads and downloads. Supply the provider API endpoint, region, bucket name, access key ID and secret access key in the Blueprint prompts. For example, an R2 account uses its HTTPS S3 API endpoint and region `auto`. Keep the S3 endpoint reachable by browsers for signed requests.
3. Generate an RSA signing key locally with `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out skillbridge-render-key.pem`. Paste the full, multiline PEM into the Auth service's `JWT_PRIVATE_KEY_PEM` prompt. Keep the PEM out of Git and retain it securely across deploys. Set `DEMO_ADMIN_EMAIL` and a strong, unique `DEMO_ADMIN_PASSWORD` of at least 10 characters to bootstrap the first administrator. The Blueprint also seeds a public demo catalog.
4. Set the Gateway's `CORS_ALLOWED_ORIGIN` to the public HTTPS frontend origin, with no trailing slash. For the default service name that is typically `https://skillbridge-frontend.onrender.com`. Check the actual assigned URL in Render and update this setting if it differs. Enrollment uses the same setting for public certificate links.
5. Review the charges and save the Blueprint when ready. Check each service's deployment logs. Once the PostgreSQL migrations finish and services are live, open the frontend URL.

## Verify the deployment

Register a learner, sign in as admin, create and publish a course, then enroll as the learner. Confirm the My Enrollments page loads, Socket.IO connects over HTTPS, an image upload succeeds, and certificate links use the public origin. On a dedicated demo environment, run the full smoke script with `SKILLBRIDGE_URL`, `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD` in your shell environment using `npm run test:integration`. The script creates test data.

## Estimated recurring cost

The Blueprint starts at approximately **US$83/month** based on seven Starter Docker services at $7 each, four Basic-256mb Postgres instances at $6 each, and one Starter Key Value instance at $10. The Blueprint starts each Postgres instance with 1 GB of disk. Budget separately for database storage, bucket usage, bandwidth and applicable taxes. Confirm pricing in the dashboard, and check JVM memory under load before relying on the Starter instances. A smaller paid setup can use one Postgres instance with separate logical databases and roles for the four services, which requires provisioning those databases and wiring their credentials separately.

[Render pricing](https://render.com/pricing) · [Free instance limitations](https://render.com/docs/free) · [Deploying with Blueprints](https://render.com/docs/blueprint) · [Multiple databases on one instance](https://render.com/docs/postgresql-creating-connecting#adding-multiple-databases-to-a-single-instance)
