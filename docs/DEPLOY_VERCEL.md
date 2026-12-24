# Deploying FolioCraft to Vercel

Free-tier path: **Vercel Hobby** (app), **Neon** (Postgres) and **Resend** (email), keeping PDF
export by running Chromium inside the serverless function. Free-tier limits and terms were checked
in December 2026 and can change.

## Required code changes

The app was built for a container with system Chromium and a local Mailpit server. SMTP
authentication, serverless PDF rendering and the Node 24 pin are implemented, and the runtime
`playwright` dependency is gone; the deployment steps below assume all of the above.

### 1. SMTP authentication (done)

`src/lib/email.ts` now builds its transport through `buildSmtpTransportOptions`, which reads the
optional `SMTP_USER` and `SMTP_PASSWORD` and passes them as `auth`. Local Mailpit keeps working
without credentials; a half-configured pair fails fast.

Port 587 uses STARTTLS, so `secure` must be `false` there; port 465 uses implicit TLS. Set
`SMTP_HOST=smtp.resend.com`, `SMTP_PORT=587`, `SMTP_USER=resend` and `SMTP_PASSWORD=<API key>`.

### 2. Serverless PDF rendering (done)

Playwright has no browser on Vercel. PDF rendering now uses `puppeteer-core` with
`@sparticuz/chromium` on Vercel and keeps the system Chromium locally:

- Both packages are in `dependencies` and `serverExternalPackages` in `next.config.ts`;
  `outputFileTracingIncludes` ships the chromium `bin/**` files with `/api/pdf/**` because the
  archive is read from a dynamic path the tracer cannot follow. The glob targets the pnpm store
  path (`node_modules/.pnpm/@sparticuz+chromium@*/.../bin/**`): the hoisted `node_modules` entry is
  a symlink, and tracing through it makes Vercel reject the serverless package
  (`invalid_zip_file`).
- `src/lib/pdf.ts` launches Puppeteer with `chromium.executablePath()`, `chromium.args` and
  `headless: "shell"` when `process.env.VERCEL` is set; otherwise it launches the system Chromium
  (`resolveChromiumExecutable()`) with `--no-sandbox`.
- `export const maxDuration = 60` is set in `src/app/api/pdf/[slug]/route.ts`.
- `src/lib/pdf.spec.ts` mocks the new renderer.
- `@playwright/test` stays a dev dependency for the E2E suite; the runtime `playwright` dependency
  was removed (task 42) and is only pulled in transitively by `@playwright/test`.

### 3. Node version (done)

`engines.node` is pinned to `24.x` in `package.json` so Vercel uses the same major version as mise
and the local toolchain. New Vercel projects default to a newer major.

### Measured in production (2026-12-20, `gru1`)

- First request on a cold instance: **~10 s** (observed range ~5–10 s while instances extracted
  Chromium); warm renders take **1.3–1.5 s**.
- `GET /api/pdf/bruce-wayne` returns a valid 174 KB, 2-page A4 PDF (`%PDF-` through `%%EOF`,
  Chromium producer) with `content-disposition: attachment` and `x-robots-tag: noindex`.
  Successful responses use `cache-control: no-store`.
- Draft and unknown slugs return 404 with Vercel's default
  `cache-control: public, max-age=0, must-revalidate`.
- The in-memory limiter allows up to 20 requests/minute per active instance, so the effective limit
  is higher while multiple instances serve traffic; counters reset on cold start.

## 1. Create the database on Neon

1. Create an account at [neon.com](https://neon.com) and a new project.
2. Pick the **AWS South America (São Paulo)** region.
3. Open **Connect** and copy both connection strings:
   - **Pooled** (host ends in `-pooler`) for the Vercel runtime.
   - **Direct** for migrations and seeding.
4. Keep both strings in the gitignored `.env.neon` at the repository root as `NEON_DIRECT`
   (host without `-pooler`) and `NEON_POOLED` (host with `-pooler`). Single-quote both values
   because the URL contains `&`.

The free plan includes 1 GB of storage, 100 CU-hours per project per month and scales to zero after
5 minutes of inactivity. That is enough for a portfolio.

## 2. Run migrations and seed

From the repository root, with `.env.neon` and the local `.env` (for the remaining variables)
filled in:

```bash
set -a; . ./.env.neon; set +a

DATABASE_URL="$NEON_DIRECT" mise exec -- pnpm db:migrate
DATABASE_URL="$NEON_DIRECT" mise exec -- pnpm seed
```

`dotenv` does not override an exported variable, so the commands target Neon while the rest of the
environment still comes from `.env`. Keep `.env.neon` readable only by you (`chmod 600`) and never
commit it.

Migrations and seeding must run **before** the first Vercel build: `generateStaticParams` queries
published profiles during `next build`, and the demo profile should be prerendered. Treat `pnpm seed`
as one-shot in production: it is row-idempotent, but it re-stamps timestamps and overwrites profile
content, so re-running it reverts edits made in the editor.

Use the direct connection for migrations. The pooled connection (`NEON_POOLED`) is for the
application runtime.

## 3. Set up email on Resend

1. Create an account at [resend.com](https://resend.com).
2. Add a domain under **Domains** and configure the DNS records (SPF and DKIM) at your registrar.
3. Create an API key under **API Keys** and copy the `re_...` value.
4. SMTP settings: host `smtp.resend.com`, port `587`, user `resend`, password = API key.

The free plan allows 100 emails per day and 3,000 per month.

Without a verified domain, Resend only delivers to your own address through
`onboarding@resend.dev`. In that case the seeded demo login still works, but a recruiter cannot
complete email signup. As an alternative, configure GitHub OAuth and leave email signup limited.

Production currently runs in that mode while no domain is registered: SMTP uses `smtp.resend.com`
on port `587` with `SMTP_FROM=FolioCraft <onboarding@resend.dev>`, so recruiters still cannot
complete email signup. Task 48 covers adding and verifying a custom domain in Resend, switching
`SMTP_FROM` to `no-reply@<domain>`, and retesting signup and reset from a non-owner address.

On 2026-12-24 an attempt to get a free site domain (`dracarys.is-a.dev`, is-a.dev PR #66844) was
denied because root subdomains must relate to software development and nested subdomains require
owning the root; Resend also rejects free public domains (`422`). The unverified Vercel domain was
removed, so production stays on `https://foliocraft-seven.vercel.app` and the custom-domain/email
work moved to task 48, which needs an owned domain.

Measured in production on 2026-12-20: a real signup with the Resend account owner's address
received the verification email (Resend reported `delivered`), the verification link returned 302
to `/`, and the account could sign in afterwards. A password reset request delivered the second
email; its `/api/auth/reset-password/<token>` link redirected to `/reset-password?token=...`, and
submitting a new password accepted the new password, rejected the old one with 401, and
`/dashboard` returned 200. The test user was removed from Neon afterwards.

## 4. Generate the Better Auth secret

```bash
openssl rand -base64 32
```

## 5. Create the Vercel project

1. Go to [vercel.com/new](https://vercel.com/new) and import `Gui-dev/app-portfolio`.
2. Keep the detected **Next.js** framework, root directory `./`, build command `pnpm build` and
   install command `pnpm install`.
3. Under **Settings → Build and Deployment → Node.js Version**, select **24.x**.
4. The production domain will be `https://<project-name>.vercel.app`. Pick an available name; if
   Vercel appends a suffix, update the URLs below before deploying.

## 6. Environment variables (Production)

| Variable               | Value                                    |
| ---------------------- | ---------------------------------------- |
| `DATABASE_URL`         | Neon **pooled** connection string        |
| `DATABASE_TEST_URL`    | same string (the env schema requires it) |
| `BETTER_AUTH_SECRET`   | output of `openssl rand -base64 32`      |
| `BETTER_AUTH_URL`      | `https://<project>.vercel.app`           |
| `NEXT_PUBLIC_APP_URL`  | same URL, without a trailing slash       |
| `SMTP_HOST`            | `smtp.resend.com`                        |
| `SMTP_PORT`            | `587`                                    |
| `SMTP_USER`            | `resend`                                 |
| `SMTP_PASSWORD`        | Resend API key (`re_...`)                |
| `SMTP_FROM`            | `FolioCraft <no-reply@yourdomain.com>`   |
| `GITHUB_CLIENT_ID`     | optional                                 |
| `GITHUB_CLIENT_SECRET` | optional                                 |

Current production uses `SMTP_FROM=FolioCraft <onboarding@resend.dev>` while no domain is verified;
switch it to the domain sender from section 9 when the custom domain is added.

To use preview deployments, add the same variables to **Preview** as well, but see the CSP caveat
below.

## 7. Deploy

Click **Deploy**. The build installs with pnpm, runs `next build`, queries Neon for
`generateStaticParams` and prerenders the public pages.

## 8. Post-deploy checks

- `/api/health` returns `{"status":"ok"}`.
- `/bruce-wayne` renders the seeded public profile.
- `/explore` lists published profiles.
- Sign in with `bruce@wayne.dev` and the production demo password (stored outside the repo; the
  seeded `foliocraft-demo` is public and rotated after the first deploy) and open the editor.
- `/api/pdf/bruce-wayne` returns `200` with `application/pdf`.
- Sign up with a real address, open the verification link from the delivered email, then request
  and complete a password reset. Delivery requires a verified Resend domain, or the Resend
  account owner's address when using `onboarding@resend.dev`.
- The seeded `foliocraft-demo` password is publicly documented; rotate it for both demo accounts
  right after the first deploy (the rotation in Neon was done after the task 44 checks). Keep the
  production value outside the repository for later checks.

### Measured SEO and auth on the production URL (2026-12-24)

Vercel Production has `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_URL` set to
`https://foliocraft-seven.vercel.app`. Measured on that URL:

- `/` returns 200 with `<link rel="canonical" href="https://foliocraft-seven.vercel.app">` and
  absolute Open Graph/Twitter image URLs; `/opengraph-image` returns a 1200×630 PNG.
- `/bruce-wayne` returns 200 with an absolute canonical, `og:url`, `og:image`
  (`/bruce-wayne/opengraph-image`, also a 1200×630 PNG) and `Person` JSON-LD whose `url`, `image`
  and `sameAs` links use the production URL.
- `/sitemap.xml` lists only `/`, `/explore` and `/bruce-wayne` (the `clark-kent` draft is absent);
  `/robots.txt` points to `https://foliocraft-seven.vercel.app/sitemap.xml` and disallows private
  routes. `/clark-kent` returns 404.
- Email/password sign-in with the seeded demo account returns 200 and `/dashboard` plus
  `/dashboard/settings` return 200 with the session cookie.
- Production has no `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET`; GitHub OAuth is optional and remains
  disabled. If it is enabled later, point its callback at the final domain.

## 9. Custom domain (optional)

Task 48 keeps the production URL on `foliocraft-seven.vercel.app` for now. A custom domain requires
a domain you own: Resend rejects free public domains such as `is-a.dev`.

1. Add the owned domain under **Settings → Domains** and configure DNS.
2. Add the same domain in Resend, configure the SPF/DKIM DNS records and wait for verification.
   Then set `SMTP_FROM=FolioCraft <no-reply@yourdomain.com>` in Vercel Production.
3. Update `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_URL` to `https://yourdomain.com`.
4. **Redeploy**: `NEXT_PUBLIC_APP_URL` is baked into the build.
5. If GitHub OAuth is enabled, update its callback URL to
   `https://yourdomain.com/api/auth/callback/github`.
6. Sign up from a non-owner address, confirm Resend reports the verification email as `delivered`
   and complete the password reset flow, then remove the test user from Neon.

## Project-specific pitfalls

- **`NEXT_PUBLIC_APP_URL` is baked at build time.** Changing the domain requires a redeploy.
- **CSP uses `connect-src 'self'`.** The auth client sends requests to the absolute app URL, so
  authentication breaks on preview domains that differ from `NEXT_PUBLIC_APP_URL`. For this
  portfolio, disable previews or accept that only Production is fully functional.
- **`DATABASE_TEST_URL` is required** by `envSchema`, even when tests do not run on Vercel. Set it to
  the same Neon URL.
- **The build reads the database.** Run migrations first or the build fails.
- **Pooled vs direct connections.** Use the pooled string at runtime and the direct string for
  migrations, `pg_dump` and other session-level work.
- **Neon runs a newer Postgres major than local.** Neon provisioned Postgres 18 while local and CI
  use 16; migrations apply cleanly today, but check new SQL that depends on server defaults.
- **Function region matches the database.** The project's serverless function region is `gru1`
  (São Paulo) to sit next to Neon; the Vercel default `iad1` adds cross-region latency to every DB
  query and PDF render.
- **Cold start headroom.** Chromium extraction can take 5–10 s and browser acquisition has no
  timeout, so a slow extraction plus the 45 s render timeout approaches `maxDuration = 60`. Add a
  launch timeout that returns 503 early if cold starts regress.
- **The rate limiter is in memory**, so limits are per function instance, not global.
- **Vercel Hobby is for personal, non-commercial use.** A portfolio fits.
- **`output: "standalone"` is ignored by Vercel.** It exists for the container deployment described
  in [`OPERATIONS.md`](OPERATIONS.md).
- **PDF bundle size.** The serverless function must stay under Vercel's 250 MB uncompressed limit.
  `@sparticuz/chromium` fits; the first request after a cold start is slower because Chromium is
  extracted into `/tmp`.
- **Free-tier terms change.** Recheck Vercel, Neon and Resend limits before relying on them.
