# Deploying FolioCraft to Vercel

Free-tier path: **Vercel Hobby** (app), **Neon** (Postgres) and **Resend** (email), keeping PDF
export by running Chromium inside the serverless function. Free-tier limits and terms were checked
in December 2026 and can change.

## Required code changes

The app was built for a container with system Chromium and a local Mailpit server. Two changes are
required before a Vercel deployment is fully functional, plus a Node version pin.

### 1. SMTP authentication

`src/lib/email.ts` creates a Nodemailer transport without credentials. Mailpit accepts that; Resend
does not. Add `SMTP_USER` and `SMTP_PASSWORD` to `src/lib/env-schema.ts` as optional values, so local
Mailpit keeps working, and pass them as `auth`:

```ts
const transporter = nodemailer.createTransport({
	host: env.SMTP_HOST,
	port: env.SMTP_PORT,
	secure: env.SMTP_PORT === 465,
	auth:
		env.SMTP_USER && env.SMTP_PASSWORD
			? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
			: undefined,
});
```

Port 587 uses STARTTLS, so `secure` must be `false` there; port 465 uses implicit TLS.

### 2. Serverless PDF rendering

Playwright has no browser on Vercel. Use `puppeteer-core` with `@sparticuz/chromium` on Vercel and
keep the system Chromium locally:

```bash
pnpm add puppeteer-core @sparticuz/chromium
pnpm remove playwright
```

- Add both packages to `serverExternalPackages` in `next.config.ts`.
- In `src/lib/pdf.ts`, launch Puppeteer with `await chromium.executablePath()` when
  `process.env.VERCEL` is set; otherwise keep `resolveChromiumExecutable()`.
- Set `export const maxDuration = 60` in `src/app/api/pdf/[slug]/route.ts`.
- Update `src/lib/pdf.spec.ts` to mock the new renderer.
- Keep `@playwright/test` as a dev dependency for the E2E suite.

Without change 1, email verification and password reset fail. Without change 2, `/api/pdf/[slug]`
returns 503.

### 3. Node version

Pin `engines.node` to `24.x` in `package.json` so Vercel uses the same major version as mise and
the local toolchain. New Vercel projects default to a newer major.

## 1. Create the database on Neon

1. Create an account at [neon.com](https://neon.com) and a new project.
2. Pick the **AWS South America (São Paulo)** region.
3. Open **Connect** and copy both connection strings:
   - **Pooled** (host ends in `-pooler`) for the Vercel runtime.
   - **Direct** for migrations and seeding.
4. Keep the direct string as `NEON_DIRECT`.

The free plan includes 1 GB of storage, 100 CU-hours per project per month and scales to zero after
5 minutes of inactivity. That is enough for a portfolio.

## 2. Run migrations and seed

From the repository root, with the local `.env` filled in for the remaining variables:

```bash
export NEON_DIRECT='postgresql://user:password@ep-xxxx.sa-east-1.aws.neon.tech/neondb?sslmode=require'

DATABASE_URL="$NEON_DIRECT" mise exec -- pnpm db:migrate
DATABASE_URL="$NEON_DIRECT" mise exec -- pnpm seed
```

`dotenv` does not override an exported variable, so the command targets Neon while the rest of the
environment still comes from `.env`. Migrations and seeding must run **before** the first Vercel
build: `generateStaticParams` queries published profiles during `next build`, and the demo profile
should be prerendered.

Use the direct connection for migrations. The pooled connection is for the application runtime.

## 3. Set up email on Resend

1. Create an account at [resend.com](https://resend.com).
2. Add a domain under **Domains** and configure the DNS records (SPF and DKIM) at your registrar.
3. Create an API key under **API Keys** and copy the `re_...` value.
4. SMTP settings: host `smtp.resend.com`, port `587`, user `resend`, password = API key.

The free plan allows 100 emails per day and 3,000 per month.

Without a verified domain, Resend only delivers to your own address through
`onboarding@resend.dev`. In that case the seeded demo login still works, but a recruiter cannot
complete email signup. As an alternative, configure GitHub OAuth and leave email signup limited.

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

To use preview deployments, add the same variables to **Preview** as well, but see the CSP caveat
below.

## 7. Deploy

Click **Deploy**. The build installs with pnpm, runs `next build`, queries Neon for
`generateStaticParams` and prerenders the public pages.

## 8. Post-deploy checks

- `/api/health` returns `{"status":"ok"}`.
- `/bruce-wayne` renders the seeded public profile.
- `/explore` lists published profiles.
- Sign in with `bruce@wayne.dev` / `foliocraft-demo` and open the editor.
- `/api/pdf/bruce-wayne` returns `200` with `application/pdf` (only after the PDF change).
- Sign up with a real address and receive the verification email (only with a verified Resend
  domain).

## 9. Custom domain (optional)

1. Add the domain under **Settings → Domains** and configure DNS.
2. Update `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_URL` to `https://yourdomain.com`.
3. **Redeploy**: `NEXT_PUBLIC_APP_URL` is baked into the build.
4. If GitHub OAuth is enabled, update its callback URL to
   `https://yourdomain.com/api/auth/callback/github`.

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
- **The rate limiter is in memory**, so limits are per function instance, not global.
- **Vercel Hobby is for personal, non-commercial use.** A portfolio fits.
- **`output: "standalone"` is ignored by Vercel.** It exists for the container deployment described
  in [`OPERATIONS.md`](OPERATIONS.md).
- **PDF bundle size.** The serverless function must stay under Vercel's 250 MB uncompressed limit.
  `@sparticuz/chromium` fits; the first request after a cold start is slower because Chromium is
  extracted into `/tmp`.
- **Free-tier terms change.** Recheck Vercel, Neon and Resend limits before relying on them.
