# Follow-ups — FolioCraft

Items below were raised by independent reviews and accepted as **non-blocking** when their task
closed. They are not part of the 15-task plan, do not block the green gate, and have status
`Deferred`. Reopen one only with explicit authorization.

The full history is in `.superpowers/sdd/2026-11-17-foliocraft-implementation/progress.md`; this
file is the readable index.

> **Status update (2026-12-09):** these items were absorbed into the planned hardening tasks in
> [`TASKS.md`](./TASKS.md): PDF → Task 26, SEO/OG → Task 32, accessibility → Task 35, UX/tests →
> Task 36, hygiene → Task 37. Tasks 36 and 37 are closed, so their items moved to the resolved
> section below; tasks 26, 32 and 35 are also closed but their rows are kept here until their own
> bookkeeping pass.

## Priority 1 — production robustness

| Item                                                        | Current evidence                                                                                                                                           | Source            | Why deferred                  |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ----------------------------- |
| Set `metadataBase` in `src/app/layout.tsx`                  | No `metadataBase`; file-convention Open Graph URLs can fall back to `localhost` in production                                                              | Task 11 review    | Deployment-specific           |
| Bound the whole PDF render, not only navigation             | `src/lib/pdf.ts:100` sets `timeout: 30_000` on `page.goto`; `newPage`, `emulateMedia` and `pdf` are untimed                                                | Task 12 review    | Long-tail robustness          |
| Avoid stale launch clearing the current PDF browser promise | `src/lib/pdf.ts:61` clears `__foliocraftPdfBrowserPromise` unconditionally in `.catch()`, so a stale launch can clear a newer one during shutdown/relaunch | Task 12 re-review | Rare race; no orphan observed |
| Derive the SEO canonical e2e URL from `NEXT_PUBLIC_APP_URL` | `tests/e2e/seo.spec.ts:7` uses `E2E_BASE_URL` instead                                                                                                      | Task 11 review    | Test-only concern             |

## Priority 2 — accessibility and UX

| Item                                                   | Current evidence                                                                    | Source         | Why deferred                                          |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------- |
| Restore a `main` landmark in the editor                | `src/components/editor/editor-shell.tsx` has no `<main>`; the tabs root replaced it | UI-3 review    | Plan-mandated structure; fix with `Tabs.Root asChild` |
| Give the nav and the tablist distinct accessible names | `src/components/editor/tab-nav.tsx:26` and `:28` both use `Seções do editor`        | UI-2 review    | Cosmetic screen-reader distinction                    |
| Add `aria-describedby` for field errors                | Auth and settings forms set `aria-invalid` but no field references its error text   | Task 13 review | Matches the existing form pattern                     |

## Priority 3 — hygiene and test fidelity

| Item                                                          | Current evidence                                                                                                           | Source                    | Why deferred                                 |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------------- |
| Suppress or migrate the Vite `configLoader: 'native'` warning | Emitted on every `pnpm test` run                                                                                           | UI-1 / UI-3 review        | Pre-existing toolchain warning               |
| Keep the editor footer test off implicit landmarks            | `src/components/editor/editor-shell.spec.tsx:57` queries `contentinfo`                                                     | UI-4 review               | Still passes; brittle if markup changes      |
| Assert PNG dimensions in the OG e2e                           | `tests/e2e/seo.spec.ts:59` checks content type only                                                                        | Task 11 review            | Dimensions verified manually                 |
| Strengthen PDF reuse/page-count coverage                      | Task 15 added a unit test for a single launch and a draft-print e2e; an old-slug print case and geometry assertions remain | Task 12 / Task 15 reviews | Smoke coverage accepted                      |
| Record the accepted slug TOCTOU risk                          | Slug conflicts are caught by the DB unique constraint and returned as a field error                                        | Task 7 rereview-2         | Accepted race; no duplicate can be committed |
| Re-check token-only visual approximations                     | UI-1 logo glyph, slug pill and URL prefix use design tokens instead of exact Figma pixels                                  | UI-1 review               | Token-only constraint is a product rule      |

## Explicitly out of scope — not follow-ups

The following were ruled outside their task briefs/spec and are **not** open work: GitHub OAuth
e2e, password field on account deletion, missing-profile deletion, Figma pixel fidelity beyond
tokens, orphaned email-verification rows, historical-slug OG revalidation, multi-provider auth and
a full screen-reader audit (Task 13 ruling). The current-year footer is intentional (Task 6).

## Resolved historically — no action

Already fixed in later commits: Task 1 env eager validation, Task 4 escaped email URLs, Task 5
Zod messages and test-DB guard, Task 6 Figma alignment and dead selectors, Task 9 labelled
footers, Task 12 shutdown race, Task 14 CI helpers and seed slug guards.

Closed by Task 36: the delete dialog wraps `deleteAccount` in `try/finally` (a thrown action can
no longer leave `isPending` true), the published action reads `Despublicar`, and clipboard write
rejections are caught. Closed by Task 37: `DATABASE_URL`/`DATABASE_TEST_URL` accept only
`postgres://` and `postgresql://`, and `@types/node` tracks Node 24.

## Last verified

`HEAD 91d0930`, board rows 1–37 `Sim / [x]` (row 38 open), gate green: lint 226 files, typecheck
clean, Vitest 66 files / 500 tests, build 14/14, Playwright editor + settings 11/11.
