#!/bin/bash
# Prints the scraper image's fingerprint: 12 hex characters of a SHA-256 over every file
# the image is built from, so a change elsewhere (dashboard, functions, docs) leaves it
# unchanged and Cloud Build reuses the image (cloudbuild.yaml). The list must match the
# COPY lines in scraper-service/Dockerfile: a file left out here would not rebuild the
# image when it changes.
# Usage: bash image-fingerprint.sh [repo root]   (default: the current folder)
set -euo pipefail
cd "${1:-.}"

# Assigned first, so a failure prints nothing (pipefail fails the assignment, -e stops).
fingerprint=$({
  printf '%s\n' \
    package.json package-lock.json tsconfig.base.json \
    shared/package.json shared/tsconfig.json \
    scraper-service/package.json scraper-service/tsconfig.json scraper-service/Dockerfile
  find shared/src scraper-service/src -type f
} | LC_ALL=C sort | while IFS= read -r file; do
  # A missing file is a broken list, not an empty one: fail instead of hashing less.
  [ -f "$file" ] || { echo "image-fingerprint: missing $file" >&2; exit 1; }
  # Path and content both count, so a rename changes the fingerprint too.
  printf '%s  %s\n' "$(sha256sum < "$file" | cut -d' ' -f1)" "$file"
done | sha256sum | cut -c1-12)
echo "$fingerprint"
