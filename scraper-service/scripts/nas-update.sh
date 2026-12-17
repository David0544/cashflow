#!/bin/sh
# Updates the NAS scraper container to an image tag, by default `latest`.
# Does nothing if the running container already uses that image; if the new
# container does not start, the previous image is started again.
# Runs on the QNAP as root; keep a copy at /share/cashflow-secrets/nas-update.sh.
# Usage: sh nas-update.sh [tag]   (tag: `latest` or a commit SHA, to pin or roll back)
set -eu

TAG="${1:-latest}"
REGISTRY="me-west1-docker.pkg.dev"
IMAGE="$REGISTRY/cashflow-517913/cloud-run-source-deploy/cashflow:$TAG"
NAME="cashflow-scraper"
KEY="/share/cashflow-secrets/gcp-key.json"

start_container() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker run -d --name "$NAME" --restart unless-stopped \
    -p 127.0.0.1:8090:8080 \
    --memory 2g \
    -v "$KEY":/secrets/gcp-key.json:ro \
    -e GOOGLE_APPLICATION_CREDENTIALS=/secrets/gcp-key.json \
    -e GOOGLE_CLOUD_PROJECT=cashflow-517913 \
    "$1" >/dev/null
}

# The service has no health endpoint; its startup log line is the readiness signal.
wait_ready() {
  i=0
  while [ "$i" -lt 30 ]; do
    if docker logs "$NAME" 2>&1 | grep -q 'listening on port'; then
      return 0
    fi
    i=$((i + 1))
    sleep 1
  done
  return 1
}

# Docker stores the key in its config while logged in, so always log out.
trap 'docker logout "$REGISTRY" >/dev/null 2>&1 || true' EXIT
docker login -u _json_key --password-stdin "https://$REGISTRY" < "$KEY" >/dev/null
# Pull before touching the running container, so a bad tag leaves it in place.
docker pull -q "$IMAGE" >/dev/null
docker logout "$REGISTRY" >/dev/null

NEW_ID=$(docker image inspect -f '{{.Id}}' "$IMAGE")
# By ID, not tag: pulling `latest` has already moved the tag to the new image.
PREV_ID=$(docker inspect -f '{{.Image}}' "$NAME" 2>/dev/null || true)
RUNNING=$(docker inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null || true)

if [ "$NEW_ID" = "$PREV_ID" ] && [ "$RUNNING" = "true" ]; then
  echo "$NAME already runs $IMAGE ($NEW_ID); nothing to do"
  exit 0
fi

start_container "$IMAGE"
if wait_ready; then
  echo "$NAME now runs $IMAGE ($NEW_ID)"
  if [ -n "$PREV_ID" ] && [ "$PREV_ID" != "$NEW_ID" ]; then
    # Frees space; fails harmlessly if the image is in use or has several tags.
    # A later rollback re-pulls by commit SHA.
    docker rmi "$PREV_ID" >/dev/null 2>&1 || true
  fi
  exit 0
fi

echo "$NAME did not report ready within 30s; recent logs:" >&2
docker logs --tail 50 "$NAME" >&2

if [ -z "$PREV_ID" ] || [ "$PREV_ID" = "$NEW_ID" ]; then
  echo "No previous image to roll back to" >&2
  exit 1
fi

echo "Rolling back to $PREV_ID" >&2
start_container "$PREV_ID"
if wait_ready; then
  echo "Rollback succeeded; $NAME runs $PREV_ID" >&2
else
  echo "Rollback also failed to start; check docker logs $NAME" >&2
fi
exit 1
