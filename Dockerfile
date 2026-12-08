# syntax=docker/dockerfile:1

# Production image for FolioCraft.
#
# Multi-stage build on the same Node major as .nvmrc/engines. The runtime stage
# carries Debian's Chromium because `src/lib/pdf.ts` launches a real browser for
# PDF export; `PLAYWRIGHT_CHROMIUM_PATH` points Playwright at it.
#
# Public pages are SSG + ISR, so `next build` prerenders them from the data in
# a real database. `DATABASE_URL` is therefore a required build argument and
# has no default: a fallback could silently bake development data into a
# production image. Build-time values are never copied to the runtime stage.

FROM node:24-bookworm-slim AS base

# Both values are mandatory and must be supplied explicitly on every build.
ARG NEXT_PUBLIC_APP_URL
ARG DATABASE_URL
RUN if [ -z "$NEXT_PUBLIC_APP_URL" ] || [ -z "$DATABASE_URL" ]; then \
		echo "ERROR: NEXT_PUBLIC_APP_URL and DATABASE_URL are required build args and have no defaults." >&2; \
		echo "  NEXT_PUBLIC_APP_URL: public origin baked into canonical/OpenGraph metadata." >&2; \
		echo "  DATABASE_URL:       reachable, migrated database used to prerender public pages." >&2; \
		echo "Pass both with --build-arg (see docs/OPERATIONS.md)." >&2; \
		exit 1; \
	fi

ENV PNPM_HOME=/pnpm
ENV PATH=/pnpm:$PATH
RUN npm install -g pnpm@10.34.9
WORKDIR /app

# ---------------------------------------------------------------------------
# Dependencies (cached independently from the source tree)
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# ---------------------------------------------------------------------------
# Build
# ---------------------------------------------------------------------------
FROM base AS builder

# Already validated in the base stage; re-declared here because ARGs do not
# cross stage boundaries. NEXT_PUBLIC_APP_URL is baked into the static
# canonical/OpenGraph metadata; DATABASE_URL feeds build-time prerendering.
ARG NEXT_PUBLIC_APP_URL
ARG DATABASE_URL

ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV DATABASE_URL=$DATABASE_URL
ENV DATABASE_TEST_URL=$DATABASE_URL
ENV BETTER_AUTH_URL=$NEXT_PUBLIC_APP_URL
ENV SMTP_HOST=localhost
ENV SMTP_PORT=1025
ENV SMTP_FROM="FolioCraft <no-reply@foliocraft.local>"
# Throwaway build-only secret (the schema requires at least 32 characters).
ENV BETTER_AUTH_SECRET=build-only-secret-0123456789abcdef0123456789abcdef

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# ---------------------------------------------------------------------------
# Runtime
# ---------------------------------------------------------------------------
FROM node:24-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium

# System Chromium plus fonts for PDF text; no Playwright browser download.
RUN apt-get update \
	&& apt-get install -y --no-install-recommends chromium fonts-liberation ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

RUN groupadd --system --gid 1001 nodejs \
	&& useradd --system --uid 1001 --gid nodejs --create-home nextjs
ENV HOME=/home/nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# ISR rewrites pages in the container filesystem; the standalone copy may not
# include the cache directory.
RUN mkdir -p .next/cache && chown -R nextjs:nodejs .next

USER nextjs

EXPOSE 3000

# No curl in the image: liveness is checked with Node's built-in fetch.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "server.js"]
