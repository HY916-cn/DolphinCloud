# syntax=docker/dockerfile:1
# Component versions follow Supabase's official self-hosted docker-compose.yml. Every base image is pinned to the
# digest of its multi-platform index, so a tag pushed again upstream cannot change what is built. To upgrade one (or
# take a base image's security updates), change the tag and its digest together, the digest from
#   docker buildx imagetools inspect <image>:<tag> --format '{{json .Manifest.Digest}}'
# then rerun docker/smoke-test.sh and the tests of PHASE-1.md §10. The three node stages use the same image.
FROM supabase/gotrue:v2.197.0@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b AS auth
FROM postgrest/postgrest:v14.18@sha256:c7cd7e265a85b05248abf53f4473fcec7e327c282d0bd0cf60f1551996d09fcf AS postgrest
FROM caddy:2.10@sha256:c3d7ee5d2b11f9dc54f947f68a734c84e9c9666c92c88a7f30b9cba5da182adb AS caddy
FROM supabase/storage-api:v1.81.0@sha256:98ffec5d0678803783c30e404c27f4ec65e97efbe014088f2a86b4b8b54b9f54 AS storage-upstream

# The upstream Storage image is Alpine (musl); rebuild its one native module for glibc.
FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS storage
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY --from=storage-upstream /app /app
RUN cd /app && npm rebuild fs-xattr

FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS node

# The web app (client/), exported as a single-page app.
FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS client
WORKDIR /client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM postgres:17-bookworm@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7
ARG DOLPHIN_VERSION=dev
RUN apt-get update \
 && apt-get install -y --no-install-recommends supervisor curl ca-certificates libcap2-bin age "postgresql-$PG_MAJOR-pgtap" \
 && rm -rf /var/lib/apt/lists/*

COPY --from=auth /usr/local/bin/auth /usr/local/bin/auth
COPY --from=auth /usr/local/etc/auth/migrations /usr/local/etc/auth/migrations
COPY --from=postgrest /bin/postgrest /usr/local/bin/postgrest
COPY --from=caddy /usr/bin/caddy /usr/local/bin/caddy
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=storage /app /opt/storage

COPY docker/init/ /docker-entrypoint-initdb.d/
COPY supabase/migrations/ /opt/dolphin/migrations/
COPY docker/bin/ /usr/local/bin/
COPY docker/supervisord.conf /etc/supervisor/supervisord.conf
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=client /client/dist/ /srv/www/
# Every service but Postgres runs as dolphin (supervisord.conf); Caddy still binds 80/443 and must read every site file,
# whatever mode it had in the build context.
RUN useradd --system --user-group --no-create-home --home-dir /nonexistent dolphin \
 && setcap cap_net_bind_service=+ep /usr/local/bin/caddy \
 && chmod -R a+rX /srv/www

ENV DOLPHIN_VERSION=${DOLPHIN_VERSION} \
    PGDATA=/data/postgres \
    TZ=Asia/Shanghai \
    BACKUP_TIME=02:00 \
    BACKUP_RETENTION_DAYS=30 \
    XDG_DATA_HOME=/data/caddy \
    XDG_CONFIG_HOME=/data/caddy

VOLUME /data
EXPOSE 80 443
HEALTHCHECK --interval=30s --timeout=10s --start-period=3m --retries=3 CMD ["dolphin", "health"]
ENTRYPOINT ["dolphin-entrypoint"]
