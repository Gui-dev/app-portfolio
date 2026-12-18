# Operations — FolioCraft

How to build, deploy, and operate FolioCraft as a container. The image runs the
Next.js standalone server as a non-root user and ships Debian's Chromium so the
`/api/pdf/[slug]` endpoint can render PDFs.

Related docs: [`TESTING.md`](./TESTING.md) for the development gate,
[`SPEC.md`](./SPEC.md) for product behavior.

## Image contents

- `node:24-bookworm-slim` runtime (matches `.nvmrc` / `engines`), non-root `nextjs`
  user (uid/gid 1001).
- `.next/standalone` (includes traced `node_modules`, among them `puppeteer-core` and
  `@sparticuz/chromium`) plus `.next/static`, served by `node server.js` on `PORT=3000`, bound to
  `HOSTNAME=0.0.0.0`.
- System Chromium at `/usr/bin/chromium` (`PLAYWRIGHT_CHROMIUM_PATH`) and
  `fonts-liberation` for PDF text. No browser download happens at build time.
- No `curl`; the image healthcheck uses Node's built-in `fetch`.

## Building the image

```bash
podman build --format docker --network=host \
  --build-arg NEXT_PUBLIC_APP_URL=https://portfolio.example.com \
  --build-arg DATABASE_URL='postgresql://foliocraft:<percent-encoded-password>@127.0.0.1:5433/foliocraft' \
  -t docker.io/library/foliocraft:2026-12-07 .
```

Compose resolves `image: foliocraft:<tag>` to `docker.io/library/foliocraft:<tag>` on
this Podman setup. Tag direct builds with the same qualified reference if compose
will start them.

`--format docker` matters on Podman: the default OCI image format cannot carry a
`HEALTHCHECK`, and Podman silently drops it with a warning. Docker users do not
need the flag. (Compose builds supply their own healthcheck, so the stack still
reports health either way, but the image itself keeps the check only in docker
format.)

`--network=host` makes `127.0.0.1:5433` reach the host's loopback-published
Postgres. Without it, use the host address Podman exposes inside build
containers (`host.containers.internal:5432`) or any database reachable from the
build network.

Use an immutable tag (release date, git SHA, or registry digest); the compose
file picks the tag through `IMAGE_TAG` (see below).

### Build-time rules

- **Both build args are required and have no defaults.** The Dockerfile fails
  at the start of the build with an explanatory message if `NEXT_PUBLIC_APP_URL`
  or `DATABASE_URL` is empty. There is deliberately no fallback: defaulting to a
  developer database could bake development content into a production image.
- **`NEXT_PUBLIC_APP_URL` is baked into the build.** Canonical links, OpenGraph
  metadata and the PDF endpoint's self-fetch URL are derived from it. It must
  match the origin the image is served from; changing the origin requires a
  rebuild, not just a new runtime environment variable.
- **`DATABASE_URL` must point at a migrated, reachable database that contains
  the real target data.** Public pages are SSG + ISR: `next build` prerenders
  `/[slug]`, `/explore` and `sitemap.xml` from this database, and drafts are
  excluded. ISR (5 minutes) refreshes those pages after startup, but the HTML
  and sitemap baked into a fresh container reflect the build-time database, so
  a stale or development database produces a stale first render. A database
  that has not been migrated fails the build with a query error.
- **The build database credential ends up in the builder layer and the buildah
  cache on the build host** (the final runtime image does not contain it). Use a
  dedicated build role with read-only access and a short-lived credential, and
  treat the build host and its image cache as credential-sensitive.
- The builder also receives throwaway values for `BETTER_AUTH_SECRET` and `SMTP_*`
  purely to satisfy eager environment validation. `BETTER_AUTH_URL` mirrors the
  real `NEXT_PUBLIC_APP_URL` (it is used at runtime by auth), and
  `DATABASE_TEST_URL` mirrors the real build `DATABASE_URL` (unused at build and
  runtime). None of these values are copied into the runtime stage.
- Tag immutably for releases (`foliocraft:2026-12-07`, a git SHA, or a registry
  digest) rather than deploying `latest` blindly.

## Runtime environment

The image validates the environment at boot; a missing or malformed variable
stops the process immediately.

| Variable                   | Required | Notes                                                                     |
| -------------------------- | -------- | ------------------------------------------------------------------------- |
| `DATABASE_URL`             | yes      | Explicit Postgres URL; password percent-encoded. Compose requires it.     |
| `DATABASE_TEST_URL`        | yes      | Schema requires it; mirrors `DATABASE_URL` in compose; unused at runtime. |
| `BETTER_AUTH_SECRET`       | yes      | At least 32 characters; rotate only with a planned session invalidation.  |
| `BETTER_AUTH_URL`          | yes      | Public origin, normally equal to `NEXT_PUBLIC_APP_URL`.                   |
| `NEXT_PUBLIC_APP_URL`      | yes      | Must equal the build arg, otherwise canonical/OG/PDF URLs drift.          |
| `SMTP_HOST`                | yes      | Production mail relay host.                                               |
| `SMTP_PORT`                | yes\*    | Required by compose; the schema alone defaults to `1025`.                 |
| `SMTP_FROM`                | yes      | From header, e.g. `FolioCraft <no-reply@example.com>`.                    |
| `SMTP_USER`                | no       | Relay username; required together with `SMTP_PASSWORD`.                   |
| `SMTP_PASSWORD`            | no       | Relay password or API key; required together with `SMTP_USER`.            |
| `GITHUB_CLIENT_ID`         | no       | Enables GitHub sign-in only when the secret is also set.                  |
| `GITHUB_CLIENT_SECRET`     | no       | See above.                                                                |
| `LOG_LEVEL`                | no       | `debug` \| `info` \| `warn` \| `error`; defaults to `info`.               |
| `ERROR_REPORTING_URL`      | no       | Receives JSON error reports when set.                                     |
| `ERROR_REPORTING_TOKEN`    | no       | Bearer token for the error reporting endpoint.                            |
| `PLAYWRIGHT_CHROMIUM_PATH` | no       | Already `/usr/bin/chromium` in the image.                                 |
| `PORT` / `HOSTNAME`        | no       | Default `3000` / `0.0.0.0`; leave as-is in the container.                 |

\* Outside compose the schema defaults `SMTP_PORT` to `1025`; `compose.prod.yaml`
requires it explicitly so a production deploy cannot fall back to the Mailpit port.

`DATABASE_TEST_URL` is a schema quirk: the app never reads it at runtime, but
`src/lib/env.ts` parses the whole schema eagerly, so the container refuses to
start without it.

### Passwords and connection URLs

`POSTGRES_PASSWORD` is the raw password used to initialise Postgres. The two
connection URLs must contain that same password **percent-encoded**, because
`@ : / ? # %` and friends would otherwise break URL parsing:

| Raw | Encoded |
| --- | ------- |
| `@` | `%40`   |
| `:` | `%3A`   |
| `/` | `%2F`   |
| `?` | `%3F`   |
| `#` | `%23`   |
| `%` | `%25`   |
| `$` | `%24`   |

Produce the encoded value with Node:

```bash
POSTGRES_PASSWORD='p@ss:word#1' node -p "encodeURIComponent(process.env.POSTGRES_PASSWORD)"
# p%40ss%3Aword%231
```

Set `DATABASE_URL` (runtime) and `BUILD_DATABASE_URL` (build) with the encoded
form and keep `POSTGRES_PASSWORD` raw. Compose interpolates the URLs verbatim and
fails fast if `DATABASE_URL` is missing, so a wrong or unencoded URL stops the
deployment instead of booting a broken app.

**A literal `$` in a raw value must be single-quoted in `.env.production`**,
because unquoted values are interpolated by Compose: `POSTGRES_PASSWORD='pa$word#1'`
keeps the dollar, while `POSTGRES_PASSWORD=pa$word#1` silently turns `$word` into
an empty string and Postgres ends up with a different password than the encoded
URLs. The same applies to `BETTER_AUTH_SECRET` and any other secret containing
`$`. Values without `$` need no quotes. If possible, generate a URL-safe password
(`[A-Za-z0-9_-]`) to avoid both the quoting and the percent-encoding pitfalls.

## Database: migrations and seeding

The image contains no migration tooling and never migrates automatically.
Apply migrations from a checkout before starting a new version.

The migration and seed scripts import `src/lib/env.ts`, which validates the
**whole** environment eagerly, so the checkout host needs the same baseline as
development: copy `.env.example` to `.env` and fill it in (see Setup in the
README), or export the other required variables (`DATABASE_TEST_URL`,
`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`,
`NEXT_PUBLIC_APP_URL`). Those values only satisfy eager validation; the database
actually migrated is the one in the inline `DATABASE_URL`, which overrides
`.env`:

```bash
# From the repository root, with a checkout .env and the production database reachable
DATABASE_URL='postgresql://foliocraft:<percent-encoded-password>@127.0.0.1:5433/foliocraft' pnpm db:migrate
```

With the compose deployment the Postgres service publishes
`127.0.0.1:${POSTGRES_PORT:-5433}`, so the command above works on the host.

Seeding is optional and intended for demos only. It has the same `.env`
prerequisite:

```bash
DATABASE_URL='postgresql://foliocraft:<percent-encoded-password>@127.0.0.1:5433/foliocraft' pnpm seed
```

## Running with compose

`compose.prod.yaml` is independent of the development `compose.yaml`.

1. Create `.env.production` (never commit it) with at least:

   ```dotenv
   # Raw password used to initialise Postgres. Single-quote it if it contains `$`.
   POSTGRES_PASSWORD=<raw-strong-password>
   # Runtime URL: the same password percent-encoded (see "Passwords and connection URLs")
   DATABASE_URL=postgresql://foliocraft:<percent-encoded-password>@postgres:5432/foliocraft
   # Build-time URL: same credential, host loopback instead of the compose hostname
   BUILD_DATABASE_URL=postgresql://foliocraft:<percent-encoded-password>@127.0.0.1:5433/foliocraft
   BETTER_AUTH_SECRET=<at-least-32-random-characters>
   BETTER_AUTH_URL=https://portfolio.example.com
   NEXT_PUBLIC_APP_URL=https://portfolio.example.com
   SMTP_HOST=smtp.example.com
   SMTP_PORT=587
   SMTP_FROM=FolioCraft <no-reply@example.com>
   # Optional: SMTP_USER / SMTP_PASSWORD (both or neither; required by relays like Resend),
   # IMAGE_TAG=latest, APP_PORT=3000, POSTGRES_PORT=5433, POSTGRES_DB, POSTGRES_USER,
   # LOG_LEVEL, ERROR_REPORTING_URL, ERROR_REPORTING_TOKEN
   ```

   `POSTGRES_PASSWORD` stays raw; `DATABASE_URL` and `BUILD_DATABASE_URL` carry
   the same password percent-encoded. Compose requires all three URLs/values and
   fails fast if any is missing.

2. Start only Postgres (the app image does not exist yet):

   ```bash
   podman compose -f compose.prod.yaml --env-file .env.production up -d postgres
   ```

3. Apply migrations from a checkout, through the loopback-published port. The
   checkout needs a populated `.env` (or the remaining schema variables
   exported) because the script validates the whole environment eagerly; the
   inline `DATABASE_URL` is the database actually migrated:

   ```bash
   cp .env.example .env   # once, on a fresh checkout host; adjust values
   DATABASE_URL='postgresql://foliocraft:<percent-encoded-password>@127.0.0.1:5433/foliocraft' pnpm db:migrate
   ```

   `BUILD_DATABASE_URL` must point at this same migrated database.

4. Build the image. `BUILD_DATABASE_URL` is interpolated by compose into
   `build.args.DATABASE_URL`; pass it through the env file (or an exported
   variable), **not** as `--build-arg BUILD_DATABASE_URL`, which compose ignores.
   Set `IMAGE_TAG` to an immutable tag for releases:

   ```bash
   IMAGE_TAG="$(git rev-parse --short HEAD)" \
     podman compose -f compose.prod.yaml --env-file .env.production build
   ```

   This produces `foliocraft:<IMAGE_TAG>` (`foliocraft:latest` when unset) and
   the same tag is started in the next step. The compose file sets
   `build.network: host`, so the build container can reach the loopback-published
   Postgres at `127.0.0.1:${POSTGRES_PORT:-5433}` while it prerenders public
   pages. Without host networking that address would resolve inside the build
   container and fail.

5. Start the stack (same `IMAGE_TAG` as the build):

   ```bash
   IMAGE_TAG="$(git rev-parse --short HEAD)" \
     podman compose -f compose.prod.yaml --env-file .env.production up -d
   ```

   `app` waits for `postgres` to report healthy, then boots. On first boot the
   database must already be migrated (step 3). The app container gets
   `shm_size: "1gb"` so Chromium is not limited by the 64 MB default `/dev/shm`.

6. Check status:

   ```bash
   podman compose -f compose.prod.yaml ps
   podman compose -f compose.prod.yaml logs -f app
   ```

7. Stop:

   ```bash
   podman compose -f compose.prod.yaml down
   ```

The Postgres data lives in the explicitly named `foliocraft_prod_pgdata` volume
(no compose project prefix); `down` keeps it. `down -v` deletes it permanently.

The app port mapping `"${APP_PORT:-3000}:3000"` publishes on all interfaces. When
a reverse proxy on the same host is the only public entry point, bind the app to
loopback with an override, e.g. `APP_PORT=127.0.0.1:3000`, or firewall port 3000;
otherwise clients can bypass the proxy and spoof `x-forwarded-for` to evade the
PDF rate limiter. The override note applies to `podman run` too: publish
`127.0.0.1:3000:3000`, not `3000:3000`, when a proxy fronts the app.

Validate the file without starting anything:

```bash
podman compose -f compose.prod.yaml --env-file .env.production config
```

## Health and readiness

| Endpoint      | Meaning                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `/api/health` | Liveness: returns `{"status":"ok"}` without touching the database. Used by the Docker `HEALTHCHECK` and compose healthcheck. |
| `/api/ready`  | Readiness: runs `select 1`; `{"status":"ready"}` with 200, or 503 `{"status":"unavailable"}` when Postgres is unreachable.   |

Use `/api/health` to decide whether to restart a container and `/api/ready` to
decide whether to route traffic to it (load balancers, rolling deploys). A
container can be healthy while the database is down — that is intentional so a
temporary database outage does not trigger restart loops.

## PDF and Chromium

`/api/pdf/[slug]` loads `/{slug}/print` in Chromium through Puppeteer
(`puppeteer-core`) and returns `application/pdf`. Details that matter in production:

- The browser binary is Debian's `/usr/bin/chromium`; `src/lib/pdf.ts` passes
  `--no-sandbox` and the configured `PLAYWRIGHT_CHROMIUM_PATH`. `fonts-liberation`
  is installed so text does not render as empty boxes.
- Rendering failures return **503** with `{"error":"PDF_UNAVAILABLE"}`; unknown
  or draft slugs return 404. PDFs are `no-store` and `noindex`.
- The endpoint self-fetches `NEXT_PUBLIC_APP_URL`; if that origin is unreachable
  from inside the container (wrong hostname, TLS interception, proxy), PDFs fail
  even though the browser launches.
- Each instance enforces an in-memory budget of **20 PDF renders per minute per
  client**, keyed by the first `x-forwarded-for` entry or `x-real-ip`, and
  answers 429 with `retry-after` and `x-ratelimit-*` headers. A reverse proxy
  must **overwrite or sanitize** `x-forwarded-for`; if it only appends, the
  leftmost entry stays client-controlled and the limiter can be bypassed.
- The Chromium process is shared per instance and closed on `SIGTERM`/`SIGINT`.
- Containers default `/dev/shm` to 64 MB, which large documents can exhaust and
  crash the renderer. `compose.prod.yaml` sets `shm_size: "1gb"`; for a direct
  `podman run`, pass `--shm-size=1g`.

## Deployment model and limitations

- **Single instance.** The rate limiter and the ISR cache live in process or
  container memory/filesystem. Multiple replicas do not share counters, and
  each replica keeps its own `.next/cache`. Scaling horizontally requires
  externalizing the limiter and accepting per-replica ISR caches.
- **TLS terminates in front of the app.** The container serves plain HTTP on
  `3000`. Run it behind a reverse proxy or ingress that terminates TLS, sets
  `x-forwarded-proto`, and sanitizes forwarding headers.
- **Security headers** come from `next.config.ts` and are emitted in
  production: CSP, `nosniff`, `DENY`, strict referrer policy, permissions
  policy, COOP/CORP, and HSTS (`max-age=31536000; includeSubDomains`). HSTS is
  only meaningful over HTTPS; do not serve the production image over plain
  HTTP on a public address.
- **CSP assumes same-origin.** The policy is `connect-src 'self'`; serving the
  app from a different origin than `NEXT_PUBLIC_APP_URL` breaks auth requests.
  Keep `www`/apex and proxy origins aligned with the build arg.
- **Logs** go to stdout/stderr in the structured format produced by the app;
  collect them with the container runtime or a log driver. `LOG_LEVEL` controls
  verbosity.
- **Backups:** back up the Postgres volume/database with `pg_dump` on a schedule
  and test restores. The container filesystem holds only disposable build output
  and the ISR cache; nothing there needs backing up.

## Upgrade and rollback

1. Back up the database.
2. Run migrations from a checkout against the production database.
3. Build and tag the new image, then start it with the same tag:

   ```bash
   IMAGE_TAG="$(git rev-parse --short HEAD)" \
     podman compose -f compose.prod.yaml --env-file .env.production build
   IMAGE_TAG="$(git rev-parse --short HEAD)" \
     podman compose -f compose.prod.yaml --env-file .env.production up -d
   ```

   `BUILD_DATABASE_URL` in the env file must point at the migrated database;
   the build has no fallback. The tag is `foliocraft:<IMAGE_TAG>`.
4. Watch `/api/health`, `/api/ready`, `/explore` and one PDF export.
5. Roll back by starting the previous tag: set `IMAGE_TAG` to the previous value
   (a git SHA or release date) and run `up -d`. If that image was pruned, retag
   the previous image ID as `docker.io/library/foliocraft:<old-tag>` first (the
   reference compose resolves for `foliocraft:<tag>`). If a migration is not
   backwards-compatible, restore the database backup first; migrations are not
   automatically reversible.

Keep the previous image tags available until the new version has served traffic
successfully.
