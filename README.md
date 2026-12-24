# FolioCraft

FolioCraft is a portfolio/resume generator built as a single Next.js 15 App Router application. Users
create an account, edit a profile in a split-screen editor with a live preview, pick one of three
typed templates, publish at `/[slug]`, and export a real PDF.

![Bruce Wayne demo profile rendered with the Modern dark template](docs/screenshots/bruce-wayne.png)

**Live deployment:** [foliocraft-seven.vercel.app](https://foliocraft-seven.vercel.app)

The product specification lives in [`docs/SPEC.md`](docs/SPEC.md) (in Portuguese).

## Screenshots

| Landing page                                                                                       | Editor with live preview                                                                                       |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| ![FolioCraft landing page with the "O portfólio que abre portas" hero](docs/printscreens/home.png) | ![FolioCraft editor showing a Developer template profile in the live preview](docs/printscreens/dashboard.png) |

## Stack

- **Next.js 15 App Router + React 19 + TypeScript strict** — server-first routing with statically
  generated public pages and type-safe boundaries.
- **Tailwind CSS v4** — utility styling driven by typed CSS variables so templates cannot drift.
- **Postgres + Drizzle ORM** — Postgres 16 locally/CI and Neon Postgres in production, with
  migrations and a small typed query layer.
- **Better Auth** — verified email/password sign-in, password reset, and optional GitHub OAuth.
- **Nodemailer + Mailpit/Resend** — Mailpit locally and Resend SMTP (`smtp.resend.com:587`) in
  production.
- **Zod** — one source of truth for form validation, Server Actions, and boot-time environment
  validation.
- **react-hook-form** — autosaving editor forms with accessible field-level errors.
- **Playwright** — end-to-end and accessibility browser coverage.
- **Puppeteer + `@sparticuz/chromium`** — serverless Chromium PDF rendering on Vercel, system
  Chromium locally.
- **Vitest + Testing Library + MSW** — unit, component, and integration tests at the right boundary.
- **Biome, Lefthook, commitlint, pnpm** — one formatter/linter, local hooks, Conventional Commits,
  and a single package manager.

## Routes and rendering

| Route                                 | Render                      | Behavior                                                                                                               |
| ------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `/`                                   | SSG                         | Landing page with signup CTA and link to the demo profile                                                              |
| `/explore`                            | ISR 300s + `revalidatePath` | Published profiles, 12 per page; page 1 at `/explore`, next at `/explore/page/[n]`                                     |
| `/[slug]`                             | **SSG + ISR**               | `generateStaticParams` (published, max 100), `revalidate = 300`, dynamic params, 404 for drafts, 301/308 for old slugs |
| `/[slug]/print`                       | SSR                         | Single PDF source; `noindex`; 404 for drafts; resolves old slugs                                                       |
| `/api/pdf/[slug]`                     | Node runtime                | Chromium renders A4 PDF; 404 for drafts; 503 when Chromium fails                                                       |
| `/api/health`                         | Route handler               | Liveness check returning `{"status":"ok"}`                                                                             |
| `/api/ready`                          | Node runtime                | Readiness check against Postgres (`select 1`)                                                                          |
| `/[slug]/opengraph-image`             | Node runtime                | `ImageResponse` 1200×630 using the profile theme; 404 for drafts                                                       |
| `/opengraph-image`                    | Node runtime                | Landing page OpenGraph image                                                                                           |
| `/sitemap.xml`, `/robots.txt`         | `sitemap.ts` / `robots.ts`  | Published profiles only; dashboard, auth, and API paths blocked                                                        |
| `/login`, `/signup`                   | SSR                         | Better Auth                                                                                                            |
| `/forgot-password`, `/reset-password` | SSR                         | Email-based reset flow (Mailpit locally)                                                                               |
| `/dashboard`                          | Dynamic SSR                 | The editor itself, protected by a session                                                                              |
| `/dashboard/settings`                 | Dynamic SSR                 | Password, connected GitHub account, account deletion                                                                   |
| `/api/auth/[...all]`                  | —                           | Better Auth handler                                                                                                    |
| 404                                   | —                           | Dedicated reused page                                                                                                  |

Slugs are 3–30 characters matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`, with reserved names blocked and
case-insensitive comparison. Renaming a slug writes the old value to `slug_history` and responds with
a permanent redirect.

## Architecture

```
src/app/                 routes, Server Actions, metadata, sitemap, robots, OG images
src/components/ui/       accessible primitives (button, input, tabs, dialog, …)
src/components/marketing/ landing and explore surfaces
src/components/auth/     login, signup, verification, password reset forms
src/components/editor/   split-screen editor, tabs, autosave, live preview
src/components/portfolio/ shared renderer for public pages, preview, and print
src/components/settings/ account settings
src/lib/db/              Drizzle schema, client, queries, test helpers
src/lib/validation/      Zod schemas shared by forms and Server Actions
src/lib/                 auth, email, SEO, templates, slugs, PDF renderer, env parsing
drizzle/                 versioned SQL migrations
scripts/seed.ts          idempotent demo data (Bruce Wayne, Clark Kent)
tests/e2e/               Playwright specs and database/email helpers
```

Data flow: the editor saves drafts through Server Actions, which revalidate the affected paths;
public pages and `/explore` read published profiles through `src/lib/db/queries.ts`; the PDF endpoint
loads `/[slug]/print` in Chromium (Puppeteer). Preview, public page, and print all render the same
`PortfolioPage` component with tokens from the selected template.

## Local auth and email

Better Auth handles email/password accounts with verified emails and optional GitHub OAuth when
`GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are set. Verification and password-reset messages go
through Nodemailer to Mailpit:

- SMTP: `localhost:1025` (host `localhost`, port `1025`)
- Mailpit web UI: `http://localhost:8025`

Production on Vercel sends through Resend SMTP instead (`SMTP_HOST=smtp.resend.com`, port `587`).
Until an owned domain is verified in Resend, production uses `onboarding@resend.dev`, so
verification and reset emails are delivered only to the Resend account owner's address.

## Setup

Requirements: Node 24, pnpm 10, Podman with the Compose provider, and a Chromium binary for PDF
export and screenshot capture.

```bash
mise install
pnpm install
pnpm infra:up        # Postgres 16 + Mailpit via Podman Compose
cp .env.example .env # adjust values as needed
pnpm db:migrate
pnpm seed
pnpm dev             # http://localhost:3000
```

`pnpm seed` is idempotent: it upserts both demo users and profiles and can be run again at any time.

## Deployment

### Vercel (current production)

Production runs on **Vercel Hobby** with **Neon Postgres** (São Paulo) and **Resend** (email); PDF
export uses serverless Chromium (`@sparticuz/chromium`). The live site is
[`https://foliocraft-seven.vercel.app`](https://foliocraft-seven.vercel.app).

- `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_URL` are both set to the production URL.
  `NEXT_PUBLIC_APP_URL` is baked at build time, so changing the origin requires a redeploy.
- Migrations and seed data live in Neon; Vercel runtime uses the pooled connection string while
  migrations use the direct connection.
- `SMTP_FROM` currently uses `onboarding@resend.dev` because no custom domain is verified in Resend.
  That sender only delivers to the Resend account owner's address, so non-owner signup and password
  reset remain pending a verified custom domain.
- GitHub OAuth is optional and currently disabled in production.

See [`docs/DEPLOY_VERCEL.md`](docs/DEPLOY_VERCEL.md) for the full free-tier runbook, measured checks
and domain/email limitations.

### Container deployment (self-hosted alternative)

The container image runs the Next.js standalone server as a non-root `nextjs` user and bundles
Debian's Chromium for PDF export:

```bash
# First deploy: create .env.production from the template in docs/OPERATIONS.md,
# and a populated .env for the migration script (cp .env.example .env, as in Setup).
podman compose -f compose.prod.yaml --env-file .env.production up -d postgres
DATABASE_URL='postgresql://foliocraft:<percent-encoded-password>@127.0.0.1:5433/foliocraft' pnpm db:migrate
IMAGE_TAG="$(git rev-parse --short HEAD)" podman compose -f compose.prod.yaml --env-file .env.production build
IMAGE_TAG="$(git rev-parse --short HEAD)" podman compose -f compose.prod.yaml --env-file .env.production up -d

# Alternative: build directly (the database must already be migrated).
podman build --format docker --network=host \
  --build-arg NEXT_PUBLIC_APP_URL=https://portfolio.example.com \
  --build-arg DATABASE_URL='postgresql://foliocraft:<percent-encoded-password>@127.0.0.1:5433/foliocraft' \
  -t docker.io/library/foliocraft:2026-12-07 .
```

`POSTGRES_PASSWORD` is the raw database password; `DATABASE_URL`, `BUILD_DATABASE_URL` and the build
arg must carry the same password percent-encoded (`@` → `%40`, `$` → `%24`; generate it with
`node -p "encodeURIComponent(process.env.POSTGRES_PASSWORD)"`). Single-quote raw values containing
`$` in `.env.production`, otherwise Compose interpolates them. Both build args are required and have
no defaults: `NEXT_PUBLIC_APP_URL` is baked into canonical/OpenGraph metadata, and `DATABASE_URL` must
point at a migrated database because public profiles and the sitemap are prerendered at build time
(ISR refreshes them afterwards). The build fails early with a clear message if either is missing.
`compose.prod.yaml` runs Postgres 16 and the app together and tags the image `foliocraft:${IMAGE_TAG}`;
see [`docs/OPERATIONS.md`](docs/OPERATIONS.md) for the full runbook (environment, migrations, health
endpoints, PDF/Chromium, backups, upgrades).

## Demo credentials

| Account | Email             | Password          | Profile               |
| ------- | ----------------- | ----------------- | --------------------- |
| Bruce   | `bruce@wayne.dev` | `foliocraft-demo` | `/bruce-wayne`        |
| Clark   | `clark@wayne.dev` | `foliocraft-demo` | `/clark-kent` (draft) |

`/clark-kent` is intentionally unpublished: it returns 404 and is absent from `/explore` and the
sitemap.

These credentials come from `pnpm seed` for local and CI databases. The public Vercel deployment
rotates both demo passwords after the first deploy and keeps the production value outside this
repository.

## Scripts

| Command                             | Purpose                                          |
| ----------------------------------- | ------------------------------------------------ |
| `pnpm dev`                          | Start the Next.js development server             |
| `pnpm build`                        | Production build                                 |
| `pnpm start`                        | Serve the production build                       |
| `pnpm lint`                         | Biome check                                      |
| `pnpm format`                       | Biome format (write)                             |
| `pnpm typecheck`                    | TypeScript check without emit                    |
| `pnpm test`                         | Vitest unit, component, and integration projects |
| `pnpm test:coverage`                | Vitest with V8 coverage report                   |
| `pnpm test:e2e`                     | Playwright end-to-end suite                      |
| `pnpm test:a11y`                    | Accessibility and keyboard specs                 |
| `pnpm db:migrate`                   | Apply Drizzle migrations                         |
| `pnpm db:generate`                  | Generate a migration from schema changes         |
| `pnpm db:studio`                    | Open Drizzle Studio                              |
| `pnpm seed`                         | Upsert demo users and profiles                   |
| `pnpm infra:up` / `pnpm infra:down` | Start/stop Postgres and Mailpit                  |

## Tests and CI

```bash
pnpm lint && pnpm typecheck && pnpm test
pnpm seed && pnpm test:e2e
pnpm build
```

Unit and component tests are co-located with source files; integration tests use the real
`foliocraft_test` database; Playwright runs against the full local stack with `workers: 1`. See
[`docs/TESTING.md`](docs/TESTING.md) for details.

GitHub Actions runs three jobs on pushes to `main` and on pull requests:

1. **checks** — install, lint, typecheck, and Vitest with a Postgres service.
2. **build** — install, migrate, and `next build` with Postgres and the full env block.
3. **e2e** — install, migrate, idempotent `pnpm seed`, install Chromium, and run Playwright with
   Postgres and Mailpit services; the Playwright report is uploaded on failure.

## Verification

Run the full gate locally before shipping:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm seed && pnpm test:e2e
pnpm test:a11y
```

`pnpm test:a11y` checks serious and critical axe violations on all public routes and the
authenticated dashboard, plus keyboard operation of the editor and the account-deletion dialog.
Most QA scenarios are automated; the following are exercised by deterministic fixtures and can
also be inspected manually: a profile with zero sections, 100 skills, a long bio, one-word or empty
names, an accented slug, an empty-profile PDF, and a draft on every public endpoint. See
[`docs/TESTING.md`](docs/TESTING.md) for the complete Review Focus map.

## SEO checklist

- `generateMetadata` provides a title, truncated description, canonical URL, OpenGraph, and Twitter
  card data.
- `Person` JSON-LD includes name, headline, bio, URL, OG image, GitHub/LinkedIn links, and location,
  with `<` escaped.
- Dynamic 1200×630 OpenGraph images use the profile's template tokens.
- `sitemap.xml` lists the landing page, `/explore`, and published profiles only.
- `robots.txt` allows public pages and blocks dashboard, auth, and API paths.
- Drafts return 404 everywhere; `/[slug]/print` and the PDF API are `noindex`.

## Scope and non-goals

FolioCraft ships one typed profile per account with three templates (Minimal, Developer, Modern) in
light and dark modes. It does not include image uploads, contact forms, comments, analytics or view
counts, notifications beyond verification/reset, per-user custom domains, multiple resumes per
account, content translation/i18n, or arbitrary user CSS, colors, and fonts.

## Known limitations

- PDF generation requires Chromium at runtime: Vercel uses `@sparticuz/chromium`, the container
  image ships Debian's Chromium, and a missing browser returns 503.
- Production is the Vercel deployment described in [`docs/DEPLOY_VERCEL.md`](docs/DEPLOY_VERCEL.md).
  The container path (`Dockerfile`, `compose.prod.yaml`, `docs/OPERATIONS.md`) remains available
  for self-hosting; it is a single Next.js standalone server, so horizontal scaling needs an
  external rate limiter and a shared ISR cache, and TLS termination and proxy header sanitization
  are the operator's job.
- Production email is limited to the Resend account owner until a custom domain is verified; a site
  custom domain is not configured yet (Resend rejects free public domains).
- Per-user custom domains and user-supplied CSS/fonts are deliberately unsupported.
- Content is pt-BR only; there is no i18n layer.
