# SkillBridge local QA and evaluator demo

## What each check covers

- **Container health** checks whether services and dependencies are responding. The startup summary and `scripts/smoke-test.sh` cover service status, Redis, Socket.IO polling, and a private S3 round trip.
- **API business smoke** exercises real requests through the gateway. It verifies permissions, concurrent enrollment capacity, assessment state, certificates, file contents, and notification history.
- **Playwright** exercises the browser as separate admin and learner sessions. It covers user-visible navigation, course completion, certificate download, and notification recovery after disconnect.

## Start the rehearsal

1. Start Docker Desktop in Linux container mode. From the repository root open PowerShell and record `git rev-parse --short HEAD` and `docker compose version`.
2. If `.env` is missing, run `Copy-Item .env.example .env`. Set `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD`, and a random `NOTIFICATION_INTERNAL_TOKEN`. For an existing database use the administrator already bootstrapped there. Keep credentials out of the rehearsal notes.
3. Run `npm ci`, then `npm run dev`. Wait for **Running services at startup** and open `http://localhost:5173/api/auth/status` or use the frontend port in the summary. Expect `UP`.
4. From a second PowerShell terminal, set `$env:VERIFY_NOTIFICATIONS = 'true'`, `$env:DEMO_ADMIN_EMAIL`, and `$env:DEMO_ADMIN_PASSWORD` to your local test values. Set `$env:SKILLBRIDGE_URL` if the port differs from 5173. Run `npm run test:integration`. For the browser suite, run `npx playwright install chromium` once, then `npm run test:e2e`.

Use separate browser profiles for the admin and learner so their sessions stay independent. Use a third test learner for private-file permission checks. The automated tests generate unique learner emails and course titles on each run.

## Demo data and walkthrough

1. As the **admin**, create **SkillBridge Demo — Learning Online** and append a fresh run label, such as the date and time. Use **Beginner**, **15 minutes**, and **5 seats**. Save the draft.
2. Add module **Orientation** and a text lesson **Three steps to start**. Use the text “Read the lesson, mark it complete, then take the knowledge check.”
3. Add assessment **Knowledge check** with a **100%** pass threshold and one question, “What should you do before taking the assessment?” Add “Mark the lesson complete” as the correct choice and “Skip the lesson” as the other choice. Save and publish the course.
4. In the **learner** profile, register with a fresh email. Search the catalog for the run label, open the course, enroll, mark the lesson complete, and submit the correct answer. Show the passing score and open **Certificates**.
5. Download the certificate PDF and open **Verify certificate**. The downloaded PDF from this synthetic learner is the repeatable sample file. The business smoke uploads its equivalent, compares the downloaded bytes, checks access from another learner, and removes the uploaded copy.
6. For **notification recovery**, close the learner tab while leaving its browser profile open. Publish a uniquely named announcement as the admin. Reopen SkillBridge in the learner profile, open **Notifications**, verify the message appears once, mark it read, and reload.

## Test matrix

| Check | Expected result | Evidence |
| --- | --- | --- |
| Startup | Auth, Course, and Enrollment status are UP. Socket.IO responds, Redis returns PONG, and anonymous S3 access is denied. | Startup summary and container smoke output |
| Register, publish, search | A new learner signs in. Only an admin can publish. The published course is searchable and unpublished drafts are hidden. | Browser flow and business smoke |
| Enroll and complete | Enrollment starts at zero. Completing the lesson enables the assessment. A wrong answer leaves the course incomplete. | Browser flow and business smoke |
| Certificate | A passing attempt issues a PDF. Public verification works and the download is scoped to the owner. | Browser flow and business smoke |
| Private sample file | Owner uploads the PDF and reads back identical bytes. A different learner gets 404 for metadata, direct download, and signed URL. | Business smoke |
| Offline announcement | Live delivery works before closing the tab. The offline announcement appears once after reconnecting. Read state survives reload. | Playwright notification test |

For a failure, record the commit, scenario, exact steps, expected and actual result, and request method, path, and HTTP status where applicable. Capture the corresponding service log with `docker compose logs --since 10m <service>` and omit any tokens or passwords. Retest the same scenario after the fix and record the outcome in the QA PR.
