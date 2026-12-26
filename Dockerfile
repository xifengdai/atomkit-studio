# syntax=docker/dockerfile:1.7

FROM node:22-bookworm-slim AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm db:generate
RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    DATABASE_URL=file:/data/atomkit.db \
    WEB_DIST_DIR=apps/web/dist \
    PUBLIC_BASE_URL=http://localhost:8787 \
    CORS_ORIGIN=http://localhost:5173 \
    MULTI_AGENT_MODE=auto \
    MODEL_PROVIDER=ark-agent-plan \
    ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/plan/v3 \
    ARK_MODEL=ark-code-latest \
    AGENT_TURN_DELAY_MS=20 \
    LOG_LEVEL=info

COPY --from=build /app /app
RUN mkdir -p /data \
  && groupadd --system atomkit \
  && useradd --system --gid atomkit --home-dir /app --shell /usr/sbin/nologin atomkit \
  && chown -R atomkit:atomkit /data /app
USER atomkit
VOLUME ["/data"]
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["sh", "-c", "pnpm --filter @atomkit/server exec prisma db push --skip-generate && node apps/server/dist/main.js"]
