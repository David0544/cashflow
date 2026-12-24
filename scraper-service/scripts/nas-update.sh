#!/bin/sh
# Updates the NAS scraper container to an image tag, by default `latest`.
# Does nothing if the running container already uses that image, or while it is busy
# scraping or trusting a device (the next run updates it); if the new container does
# not start, the previous image is started again.
# Runs on the QNAP as root, from cron every 15 minutes (ADR-021); keep a copy at
# /share/cashflow-secrets/nas-update.sh.
# Usage: sh nas-update.sh [tag]   (tag: `latest` or a commit SHA, to pin or roll back;
#        cron moves back to `latest` at its next run, so pause the cron line to pin)
#
# Steps: 1. log in, pull, log out   2. compare image IDs, stop if unchanged
#        3. stop if the scraper is busy   4. replace the container
#        5. on success, delete the old image   6. on failure, start the previous image again
#
# Exit code: 0 = updated, already up to date, or busy; non-zero = pull failed, or the
# new image did not start (whether or not the rollback worked).

# -e: stop at the first failing command. -u: treat unset variables as errors.
set -eu

# --- Settings ---------------------------------------------------------------
TAG="${1:-latest}"                         # first argument, or `latest`
REGISTRY="me-west1-docker.pkg.dev"         # Artifact Registry host (region me-west1)
IMAGE="$REGISTRY/cashflow-517913/cloud-run-source-deploy/cashflow:$TAG"
NAME="cashflow-scraper"                    # container name used by every docker command
KEY="/share/cashflow-secrets/gcp-key.json" # runtime service account key, used for the
                                           # registry login and mounted into the container
TRUST_DIR="/share/cashflow-secrets/device-trust" # bank device trust files (ADR-017)

# --- Helpers ----------------------------------------------------------------

# Deletes the current container (if any) and starts a new one from image $1.
# Must match the `docker run` in docs/DEPLOYMENT.md.
start_container() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  # -d                      run in the background
  # --restart unless-stopped  start again after a crash or NAS reboot
  # -p 127.0.0.1:8090:8080  reachable only from the NAS itself, on port 8090
  # --memory 2g             cap for Chromium during scrapes
  # -v ...:ro               the key, read-only, at the path the app expects
  # -v .../device-trust     device trust files (ADR-017), written by the scraper
  # -e ...                  tell the Google libraries where the key and project are
  docker run -d --name "$NAME" --restart unless-stopped \
    -p 127.0.0.1:8090:8080 \
    --memory 2g \
    -v "$KEY":/secrets/gcp-key.json:ro \
    -v "$TRUST_DIR":/trust \
    -e GOOGLE_APPLICATION_CREDENTIALS=/secrets/gcp-key.json \
    -e GOOGLE_CLOUD_PROJECT=cashflow-517913 \
    "$1" >/dev/null
}

# Waits up to 30 seconds for the app's startup line. Returns 0 when it appears.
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

# --- 1. Log in, pull, log out ------------------------------------------------

# Docker stores the key in its config while logged in, so always log out:
# the trap runs on every exit, including when `set -e` stops the script early.
trap 'docker logout "$REGISTRY" >/dev/null 2>&1 || true' EXIT
docker login -u _json_key --password-stdin "https://$REGISTRY" < "$KEY" >/dev/null
# Pull before touching the running container, so a bad tag leaves it in place.
# If the image is unchanged, this downloads only the small manifest.
docker pull -q "$IMAGE" >/dev/null
docker logout "$REGISTRY" >/dev/null

# --- 2. Compare the pulled image with the running one -------------------------

# An image is the packaged app (ID like sha256:4099...); a container is a running
# instance created from an image, always named $NAME. The comparison below is
# image ID vs image ID; $NAME only says which container to ask about.

# ID of the image just pulled.
NEW_ID=$(docker image inspect -f '{{.Id}}' "$IMAGE")
# ID of the image the $NAME container was created from. By ID, not tag: pulling
# `latest` has already moved the tag to the new image.
PREV_ID=$(docker inspect -f '{{.Image}}' "$NAME" 2>/dev/null || true)
# Whether the $NAME container is running: "true", "false" (stopped or crashed),
# or empty when there is no container yet.
# -f '{{...}}' prints only that one field of `docker inspect`'s JSON.
# 2>/dev/null hides the "No such container" error on a first install, and
# `|| true` keeps `set -e` from stopping the script there: no container is a
# normal case (step 4 then simply starts one). The same applies to PREV_ID.
RUNNING=$(docker inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null || true)

# Skip only if the container already uses the newest image AND is running.
# Same image but stopped: fall through, so step 4 starts it again.
if [ "$NEW_ID" = "$PREV_ID" ] && [ "$RUNNING" = "true" ]; then
  echo "$NAME already runs $IMAGE ($NEW_ID); nothing to do"
  exit 0
fi

# --- 3. Wait while the scraper works -------------------------------------------

# A restart mid-trust would fail it (the SMS code is lost), and one mid-scrape would redo
# the scrape. Asked only of a running container; one from before /busy (it answers 404)
# or one that does not answer counts as idle, as before this check existed.
if [ "$RUNNING" = "true" ] && curl -sf -m 5 http://127.0.0.1:8090/busy 2>/dev/null | grep -q '"busy":true'; then
  echo "$NAME is busy scraping or trusting a device; the next run updates it"
  exit 0
fi

# --- 4. Replace the container (a few seconds of downtime) ---------------------

start_container "$IMAGE"

# --- 5. Success: report and free the old image ---------------------------------

if wait_ready; then
  echo "$NAME now runs $IMAGE ($NEW_ID)"
  if [ -n "$PREV_ID" ] && [ "$PREV_ID" != "$NEW_ID" ]; then
    # Frees space; fails harmlessly if the image is in use or has several tags.
    # A later rollback re-pulls by commit SHA.
    docker rmi "$PREV_ID" >/dev/null 2>&1 || true
  fi
  exit 0
fi

# --- 6. Failure: show why, then start the previous image again ----------------

echo "$NAME did not report ready within 30s; recent logs:" >&2
docker logs --tail 50 "$NAME" >&2

# Nothing to go back to on a first install, or when only a restart was attempted.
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
# Non-zero even after a good rollback: the update itself failed, and cron's log should say so.
exit 1
