# Build from the repo root: docker build -f scraper-service/Dockerfile .
# The context must include the workspace root (lockfile, shared/), not just this folder.

# --- Build stage ---
# Compiles on a current Node: TypeScript 7 ships an extensionless ESM `tsc`, which the
# Node 20.9 bundled in older Puppeteer images cannot load.
FROM node:22-slim AS build
WORKDIR /workspace

COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/tsconfig.json ./shared/
COPY scraper-service/package.json scraper-service/tsconfig.json ./scraper-service/
# --ignore-scripts skips puppeteer's Chrome download; only the runtime image needs Chrome.
RUN npm ci --ignore-scripts

COPY shared/src ./shared/src
COPY scraper-service/src ./scraper-service/src
# Only the two packages this image needs; the root `npm run build` also compiles the
# other workspaces, whose sources are not copied in (that broke builds from a0f1035 on).
RUN npx tsc -p shared/tsconfig.json && npx tsc -p scraper-service/tsconfig.json

# --- Runtime stage ---
# Official Puppeteer image includes Chromium and system shared libraries.
# The tag must match the exact puppeteer version pinned by israeli-bank-scrapers
# (`npm ls puppeteer`): each puppeteer release only drives its own Chrome build.
FROM ghcr.io/puppeteer/puppeteer:24.43.1

USER root
WORKDIR /workspace

COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY scraper-service/package.json ./scraper-service/
# Production dependencies only; the workspace link to @finance-lab/shared is recreated here.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY --from=build /workspace/shared/dist ./shared/dist
COPY --from=build /workspace/scraper-service/dist ./scraper-service/dist

# Device trust files of banks that ask for an SMS code on a new device (ADR-017); the NAS
# mounts its folder here; a trust command or dist/trust-device.js writes them.
ENV DEVICE_TRUST_DIR=/trust

USER pptruser
WORKDIR /workspace/scraper-service

ENV NODE_ENV=production
ENV PORT=8080
# Git commit of this build, recorded in the Admin tab's history (system_events).
ARG IMAGE_VERSION=
ENV IMAGE_VERSION=$IMAGE_VERSION
# Hash of the files this image is built from (scripts/image-fingerprint.sh, ADR-021): each
# scrape compares it with the newest release's to tell whether the NAS runs the latest image.
ARG IMAGE_FINGERPRINT=
ENV IMAGE_FINGERPRINT=$IMAGE_FINGERPRINT

CMD ["node", "dist/index.js"]
