#!/usr/bin/env bash
set -euo pipefail
for route in auth courses enrollments; do
  curl --fail --silent --show-error --retry 40 --retry-all-errors --retry-delay 3 "http://localhost:5173/api/$route/status" | grep '"UP"'
done
curl --fail --silent http://localhost:5173/ | grep SkillBridge

docker compose exec -T redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli ping' | grep -Fx PONG
curl --fail --silent --show-error --retry 20 --retry-all-errors --retry-delay 2 \
  'http://localhost:5173/socket.io/?EIO=4&transport=polling' | grep '^0{"sid":'

storage_url=http://localhost:9000
bucket=$(docker compose exec -T object-storage printenv S3_BUCKET)
access_key=$(docker compose exec -T object-storage printenv AWS_ACCESS_KEY_ID)
secret_key=$(docker compose exec -T object-storage printenv AWS_SECRET_ACCESS_KEY)
s3_curl() {
  curl --fail --silent --show-error --aws-sigv4 'aws:amz:us-east-1:s3' \
    --user "$access_key:$secret_key" "$@"
}
s3_curl --head --retry 20 --retry-all-errors --retry-delay 2 "$storage_url/$bucket" >/dev/null
anonymous_status=$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' "$storage_url/$bucket")
if [[ "$anonymous_status" != 403 ]]; then
  echo "Expected anonymous S3 access to return 403, got $anonymous_status" >&2
  exit 1
fi
image_path=$(mktemp)
object_url="$storage_url/$bucket/smoke-${image_path##*/}.png"
trap 'rm -f "$image_path"; s3_curl -X DELETE "$object_url" >/dev/null' EXIT
base64 -d >"$image_path" <<'PNG'
iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aHf8AAAAASUVORK5CYII=
PNG
s3_curl --upload-file "$image_path" --header 'Content-Type: image/png' "$object_url"
s3_curl "$object_url" | cmp "$image_path" -
echo 'Uploaded and downloaded a private S3 object'
