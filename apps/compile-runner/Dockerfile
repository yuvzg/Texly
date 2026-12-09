# syntax=docker/dockerfile:1

FROM node:24-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@12.18.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.json ./
COPY packages/config ./packages/config
COPY packages/shared ./packages/shared
COPY packages/latex ./packages/latex
COPY apps/compile-runner ./apps/compile-runner

RUN pnpm install --frozen-lockfile --filter @texly/compile-runner...
RUN pnpm --filter @texly/compile-runner... build

FROM node:24-slim AS runner
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/packages/latex ./packages/latex
COPY --from=builder /app/apps/compile-runner ./apps/compile-runner
COPY docker/texlive/texmf.cnf docker/texlive/seccomp-texly.json ./docker/texlive/

CMD ["node", "apps/compile-runner/dist/entrypoints/runner.js"]
