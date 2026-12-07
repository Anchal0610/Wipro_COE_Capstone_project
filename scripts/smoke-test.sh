#!/usr/bin/env bash
set -euo pipefail
for route in auth courses enrollments; do
  curl --fail --silent --show-error --retry 40 --retry-all-errors --retry-delay 3 "http://localhost:5173/api/$route/status" | grep '"UP"'
done
curl --fail --silent http://localhost:5173/ | grep SkillBridge

docker compose exec -T realtime node -e "fetch('http://127.0.0.1:8084/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
docker compose exec -T storage-service node -e "fetch('http://127.0.0.1:8085/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
echo 'Verified gateway, frontend, realtime, and storage-service health'
