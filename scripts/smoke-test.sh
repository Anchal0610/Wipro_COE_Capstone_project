#!/usr/bin/env bash
set -euo pipefail
for route in auth courses enrollments; do
  curl --fail --silent --show-error --retry 40 --retry-all-errors --retry-delay 3 "http://localhost:5173/api/$route/status" | grep '"UP"'
done
curl --fail --silent http://localhost:5173/ | grep SkillBridge
