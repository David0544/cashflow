#!/bin/sh
# Replaces the NAS scraper container with the image for a given commit SHA.
# Runs on the QNAP as root; keep a copy at /share/cashflow-secrets/nas-update.sh.
# Usage: sh nas-update.sh <commit-sha>
set -eu

TAG="${1:?usage: nas-update.sh <commit-sha>}"
REGISTRY="me-west1-docker.pkg.dev"
IMAGE="$REGISTRY/cashflow-517913/cloud-run-source-deploy/cashflow:$TAG"
NAME="cashflow-scraper"
KEY="/share/cashflow-secrets/gcp-key.json"

# Docker stores the key in its config while logged in, so always log out.
trap 'docker logout "$REGISTRY" >/dev/null 2>&1 || true' EXIT
docker login -u _json_key --password-stdin "https://$REGISTRY" < "$KEY"
# Pull before touching the running container, so a bad tag leaves it in place.
docker pull "$IMAGE"
docker logout "$REGISTRY"

docker rm -f "$NAME" 2>/dev/null || true
docker run -d --name "$NAME" --restart unless-stopped \
  -p 127.0.0.1:8090:8080 \
  --memory 2g \
  -v "$KEY":/secrets/gcp-key.json:ro \
  -e GOOGLE_APPLICATION_CREDENTIALS=/secrets/gcp-key.json \
  -e GOOGLE_CLOUD_PROJECT=cashflow-517913 \
  "$IMAGE"

# The service has no health endpoint; its startup log line is the readiness signal.
i=0
while [ "$i" -lt 30 ]; do
  if docker logs "$NAME" 2>&1 | grep -q 'listening on port'; then
    echo "$NAME is running $IMAGE"
    exit 0
  fi
  i=$((i + 1))
  sleep 1
done

echo "$NAME did not report ready within 30s; recent logs:" >&2
docker logs --tail 50 "$NAME" >&2
exit 1
