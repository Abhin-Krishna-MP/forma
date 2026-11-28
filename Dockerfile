FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=build_ca,mode=0444 \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi && npm ci
COPY . .
RUN npm run build && chmod -R a+rX /app/dist

FROM nginx:1.28-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

FROM node:24-bookworm-slim AS audio
RUN --mount=type=secret,id=build_ca,mode=0444 \
    sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources && \
    if [ -f /run/secrets/build_ca ]; then set -- -o Acquire::https::CaInfo=/run/secrets/build_ca; fi && \
    apt-get "$@" update && apt-get "$@" install -y --no-install-recommends ffmpeg libreoffice-writer libreoffice-calc libreoffice-impress qpdf ghostscript poppler-utils 7zip libarchive-tools fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --chown=node:node package.json package-lock.json ./
RUN --mount=type=secret,id=build_ca,mode=0444 \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi && npm ci --omit=dev
COPY --chown=node:node server ./server
COPY --chown=node:node src ./src
ENV NODE_ENV=production FORMA_API_HOST=0.0.0.0
USER node
EXPOSE 8787
CMD ["node", "server/index.ts"]

# Optional layout reconstruction, excluded from the standard native worker.
FROM audio AS reconstruction
USER root
RUN --mount=type=secret,id=build_ca,mode=0444 \
    if [ -f /run/secrets/build_ca ]; then set -- -o Acquire::https::CaInfo=/run/secrets/build_ca; fi && \
    apt-get "$@" update && apt-get "$@" install -y --no-install-recommends python3-venv && rm -rf /var/lib/apt/lists/*
RUN --mount=type=secret,id=build_ca,mode=0444 \
    if [ -f /run/secrets/build_ca ]; then export PIP_CERT=/run/secrets/build_ca; fi && \
    python3 -m venv /opt/reconstruction && /opt/reconstruction/bin/pip install --no-cache-dir pdf2docx==0.5.12
ENV PATH=/opt/reconstruction/bin:$PATH
USER node

FROM web AS default
