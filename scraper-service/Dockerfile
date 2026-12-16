# Official Puppeteer image includes Chromium and system shared libraries.
# The tag must match the exact puppeteer version pinned by israeli-bank-scrapers
# (`npm ls puppeteer`): each puppeteer release only drives its own Chrome build.
FROM ghcr.io/puppeteer/puppeteer:22.12.1

USER root
WORKDIR /workspace

COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/tsconfig.json ./shared/
COPY shared/src ./shared/src

COPY scraper-service/package.json scraper-service/tsconfig.json ./scraper-service/
COPY scraper-service/src ./scraper-service/src

# --ignore-scripts skips puppeteer's Chrome download; the base image already ships it.
RUN npm ci --ignore-scripts
RUN npm run build

USER pptruser
WORKDIR /workspace/scraper-service

ENV NODE_ENV=production
ENV PORT=8080

CMD ["node", "dist/index.js"]
