# Testing

- `mvn -B verify` builds all Java services and executes the MVC tests.
- `npm --prefix frontend ci && npm --prefix frontend run build` verifies the locked frontend build.
- Run `npm ci` in each Node service, then `npm --prefix backend/storage-service test` and `npm --prefix backend/socketio-service test`.
- Against a running stack and configured test administrator, export the same `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD` in your terminal, then run `npm run test:integration`. Set `VERIFY_NOTIFICATIONS=true` with a configured internal notification token. These tests add disposable employees and courses to the target database. Run against development or CI only.
- Run `npx playwright install chromium`, then `npm run test:e2e` against the running frontend. `SKILLBRIDGE_URL` selects the test target. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` selects an existing local browser.
- `bash scripts/smoke-test.sh` checks infrastructure using a running Compose stack.
