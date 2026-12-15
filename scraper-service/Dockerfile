# Official Puppeteer image includes Chromium and system shared libraries.
FROM ghcr.io/puppeteer/puppeteer:23.11.1

USER root
WORKDIR /workspace

COPY package.json tsconfig.base.json ./
COPY shared/package.json shared/tsconfig.json ./shared/
COPY shared/src ./shared/src

COPY scraper-service/package.json scraper-service/tsconfig.json ./scraper-service/
COPY scraper-service/src ./scraper-service/src

RUN npm ci --ignore-scripts
RUN npx tsc -p shared/tsconfig.json
RUN npx tsc -p scraper-service/tsconfig.json

USER pptruser
WORKDIR /workspace/scraper-service

ENV NODE_ENV=production
ENV PORT=8080

CMD ["node", "dist/index.js"]
