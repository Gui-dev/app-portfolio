# FolioCraft — Execution Board

Board de acompanhamento. **Plano detalhado:** [`plans/2026-11-17-foliocraft-implementation.md`](./plans/2026-11-17-foliocraft-implementation.md) · **Spec:** [`SPEC.md`](./SPEC.md)

Regra de execução: uma task por vez, todos os passos do plano na ordem (teste falhando → implementar → verde), gate completo, commit Conventional, marcar aqui. Na fase de **UI do editor** (histórica, já concluída), cada task terminava com `pnpm dev` + screenshot e parava até autorização explícita do usuário. No lote de **hardening pós-Task 15**, a mesma regra vale: uma task por vez, com autorização explícita antes da próxima.

- **Implementada:** o código da task já está commitado na branch (`Sim`/`Não`).
- **Status:** a task está encerrada — gate verde, review aprovado e, na fase de UI, autorização do usuário (`[x]`).

## Progresso

| #   | Task                  | Implementada | Entrega                                                                              | Gate                                                                          | Status |
| --- | --------------------- | ------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ------ |
| 1   | Bootstrap & tooling   | Sim          | Next 15 + pnpm + Biome + Lefthook + Podman + Vitest + CI base                        | `pnpm lint && pnpm typecheck && pnpm test && pnpm build`                      | [x]    |
| 2   | Tokens, UI e landing  | Sim          | Tokens do Figma, primitivas, landing; **checkpoint visual**                          | `pnpm lint && pnpm typecheck && pnpm test`                                    | [x]    |
| 3   | Schema & migrations   | Sim          | Tabelas de perfil + Drizzle + migration 0000                                         | `pnpm db:generate && pnpm db:migrate` + `\d profiles`                         | [x]    |
| 4   | Auth                  | Sim          | Better Auth, Mailpit, verificação, reset, GitHub opcional, e2e auth                  | `pnpm test && pnpm test:e2e tests/e2e/auth.spec.ts`                           | [x]    |
| 5   | Domínio               | Sim          | Slug, contratos Zod, queries, helpers de banco de teste                              | `pnpm test`                                                                   | [x]    |
| 6   | Templates & portfólio | Sim          | 3 templates × light/dark, monograma, `PortfolioPage`; grounding no Figma             | `pnpm test`                                                                   | [x]    |
| 7   | Editor base           | Sim          | Shell, aba Perfil, autosave, publish/unpublish, e2e autosave                         | `pnpm test && pnpm test:e2e tests/e2e/editor.spec.ts`                         | [x]    |
| 8   | Seções                | Sim          | Experiência (com kind + helper primeiro emprego), Projetos, Skills, e2e persistência | `pnpm test && pnpm test:e2e tests/e2e/editor.spec.ts`                         | [x]    |
| 9   | Aparência & preview   | Sim          | Aba Aparência, preview ao vivo, responsivo, e2e tema                                 | `pnpm test && pnpm test:e2e tests/e2e/editor.spec.ts`                         | [x]    |
| 10  | Página pública        | Sim          | `/[slug]` SSG/ISR, 301 de slug, 404, revalidação, e2e                                | `pnpm test:e2e tests/e2e/public-page.spec.ts tests/e2e/slug-redirect.spec.ts` | [x]    |
| 11  | SEO & explore         | Sim          | Metadata, JSON-LD, OG, sitemap, robots, `/explore`                                   | `pnpm test:e2e tests/e2e/seo.spec.ts tests/e2e/explore.spec.ts`               | [x]    |
| 12  | PDF                   | Sim          | Print route + Playwright + endpoint + botões; e2e download                           | `pnpm test:e2e tests/e2e/pdf.spec.ts`                                         | [x]    |
| 13  | Configurações         | Sim          | Senha, GitHub conectado, exclusão de conta; e2e                                      | `pnpm test:e2e tests/e2e/settings.spec.ts`                                    | [x]    |
| 14  | Seed, README, CI e2e  | Sim          | Bruce Wayne + rascunho Clark, README inglês, job e2e                                 | `pnpm test:e2e`                                                               | [x]    |
| 15  | A11y & QA             | Sim          | axe, teclado, varredura do Review Focus, gate final                                  | `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm test:e2e`     | [x]    |

## Hardening pós-Task 15 (planejado)

Melhorias solicitadas em 2026-11-29, quebradas em tasks pequenas. Nenhuma está autorizada:
`Implementada = Não` e `Status = [ ]` até execução, gate verde e review aprovado. Ordem
sugerida: **34** (quick win) → **16–21** (refactor/concorrência) → **35–37** (dívidas absorvidas) →
**22–24** (cobertura) → **25–28** (bordas) → **29–33** (operação). Dependências principais:
17→18→19→20→21; 22→23→24; 25→26; 29→30→31/32→33.

| #   | Task                            | Implementada | Entrega                                                                                                                                           | Gate                                                                             | Status |
| --- | ------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------ |
| 16  | Mapper de perfil                | Sim          | `Profile ↔ ProfileDraft` compartilhado; remove `draftFromProfile`/`toDraft` duplicados                                                            | `pnpm test && pnpm typecheck`                                                    | [x]    |
| 17  | Repositório de perfil           | Sim          | Escritas e transação do agregado saem de `actions.ts` para `profile-repository`                                                                   | `pnpm test && pnpm typecheck`                                                    | [x]    |
| 18  | Cache/revalidação de perfil     | Sim          | `profile-cache` centraliza `revalidatePath` de slug, histórico, explore e sitemap                                                                 | `pnpm test`                                                                      | [x]    |
| 19  | Serviço de perfil               | Sim          | Casos de uso em `profile-service`; actions viram wrappers finos de sessão                                                                         | `pnpm test && pnpm test:e2e tests/e2e/editor.spec.ts`                            | [x]    |
| 20  | Revisão e concorrência otimista | Sim          | Coluna `revision` + migration; save com `expectedRevision` e conflito explícito                                                                   | `pnpm db:generate && pnpm db:migrate && pnpm test`                               | [x]    |
| 21  | Conflito de autosave no editor  | Sim          | Editor trata conflito (recarregar/sobrescrever) sem last-write-wins silencioso                                                                    | `pnpm test && pnpm test:e2e tests/e2e/editor.spec.ts`                            | [x]    |
| 22  | Cobertura: tooling e baseline   | Sim          | `@vitest/coverage-v8`, script `test:coverage`, relatório e baseline documentado                                                                   | `pnpm test:coverage && pnpm lint`                                                | [x]    |
| 23  | Cobertura: 80% da lógica        | Sim          | Testes faltantes para atingir 80% nos globs de negócio acordados                                                                                  | `pnpm test:coverage`                                                             | [x]    |
| 24  | Cobertura no CI                 | Sim          | Threshold de 80% + artifact do relatório no job `checks`                                                                                          | `pnpm test:coverage` + CI verde                                                  | [x]    |
| 25  | Borda PDF injetável             | Sim          | Handler/factory com deps de db/env/renderer; testes unitários de 404/503/200                                                                      | `pnpm test && pnpm test:e2e tests/e2e/pdf.spec.ts`                               | [x]    |
| 26  | Robustez do PDF                 | Sim          | Timeout total, guarda da promise de launch e cobertura de reuse/old-slug print                                                                    | `pnpm test && pnpm test:e2e tests/e2e/pdf.spec.ts`                               | [x]    |
| 27  | Borda de settings injetável     | Sim          | Dependências de auth/db/cache injetáveis; testes de falhas sem E2E                                                                                | `pnpm test`                                                                      | [x]    |
| 28  | Bordas de e-mail e auth         | Sim          | Sender/auth config via factory; testes de falha e templates                                                                                       | `pnpm test && pnpm test:e2e tests/e2e/auth.spec.ts`                              | [x]    |
| 29  | Health e readiness              | Sim          | `/api/health` (liveness) e `/api/ready` (DB) com testes                                                                                           | `pnpm test && pnpm build`                                                        | [x]    |
| 30  | Logs estruturados e erro        | Sim          | Logger com request id + interface agnóstica; adapter de reporter opcional via env                                                                 | `pnpm test && pnpm build`                                                        | [x]    |
| 31  | Rate limit do PDF               | Sim          | Limite in-memory por IP/instância em `/api/pdf/[slug]` com 429 e headers                                                                          | `pnpm test && pnpm test:e2e tests/e2e/pdf.spec.ts`                               | [x]    |
| 32  | Headers, CSP e SEO de produção  | Sim          | Security headers/CSP + `metadataBase`, canonical e dimensões OG                                                                                   | `pnpm test && pnpm build`                                                        | [x]    |
| 33  | Container com Chromium          | Sim          | Dockerfile/healthcheck, compose de produção e docs de operação                                                                                    | `podman build` + smoke local                                                     | [x]    |
| 34  | Config ESM do Vitest            | Sim          | Elimina aviso `configLoader: native` sem mudar os projetos de teste                                                                               | `pnpm test && pnpm lint && pnpm typecheck`                                       | [x]    |
| 35  | Landmarks e erros acessíveis    | Sim          | `main` no editor, nomes distintos para nav/tablist e `aria-describedby` nos erros                                                                 | `pnpm test && pnpm test:a11y`                                                    | [x]    |
| 36  | UX e testes do editor           | Sim          | Diálogo de exclusão com `try/finally`, label publicar/despublicar, clipboard seguro, sobrescrever retoma o publicar e publicar aguarda o autosave | `pnpm test && pnpm test:e2e tests/e2e/editor.spec.ts tests/e2e/settings.spec.ts` | [x]    |
| 37  | Higiene de config e tipos       | Sim          | `DATABASE_URL` só `postgres` e `@types/node` alinhado ao Node 24                                                                                  | `pnpm test && pnpm build`                                                        | [x]    |
| 38  | Unique violation no Drizzle     | Sim          | `isUniqueViolation` lê `error.cause.code`; retry e `slug-taken` voltam a funcionar em corrida de slug                                             | `pnpm test`                                                                      | [x]    |

**Decisões fechadas (2026-11-29):** 20/21 revisão otimista; 22–24 começam report-only e só depois
aplicam 80% no CI; 30 interface agnóstica com adapter opcional; 31 in-memory por instância; 33
container com Chromium. Dívidas de `docs/FOLLOW_UPS.md` absorvidas: PDF → 26; SEO/OG → 32;
a11y → 35; UX/testes → 36; higiene → 37. O slug TOCTOU continua aceito pela constraint única e
pelo tratamento de conflito; não gera task própria.

## Deploy na Vercel (planejado)

Caminho gratuito definido em [`DEPLOY_VERCEL.md`](./DEPLOY_VERCEL.md): Vercel Hobby + Neon + Resend,
com PDF serverless. Tasks pequenas, uma por vez, com autorização explícita antes da próxima.
`Implementada = Não` e `Status = [ ]` até execução, gate verde e review aprovado.

Ordem sugerida: **39 → 40 → 41 → 42 → 43 → 44 → 45 → 46 → 47 → 48**. Dependências: 39 e 40 são
independentes; 41→40; 42→41; 43 é independente; 44→39+42+43; 45, 46 e 47→44; 48→46+47 e exige
domínio próprio registrado (Resend rejeita domínios públicos gratuitos).

| #   | Task                            | Implementada | Entrega                                                                                                                                                                            | Gate                                                                              | Status |
| --- | ------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------ |
| 39  | SMTP autenticado                | Sim          | `SMTP_USER`/`SMTP_PASSWORD` opcionais no `env-schema`; `email.ts` com `auth` e `secure` por porta; testes de transporte com e sem credenciais                                      | `pnpm test && pnpm typecheck`                                                     | [x]    |
| 40  | Renderer de PDF serverless      | Sim          | `puppeteer-core` + `@sparticuz/chromium` atrás de `PdfRenderer`; Chromium do sistema no local; `serverExternalPackages` e `maxDuration` na rota; testes unitários                  | `pnpm test && pnpm typecheck`                                                     | [x]    |
| 41  | Regressão de PDF e print        | Sim          | Mocks e E2E atualizados para o novo renderer; download, reuse, perfil esparso e paridade preview/pública/print                                                                     | `pnpm test:e2e tests/e2e/pdf.spec.ts tests/e2e/public-page.spec.ts`               | [x]    |
| 42  | Node 24 e build de produção     | Sim          | `engines.node` em `24.x`; `playwright` fora das dependências de produção; build limpo                                                                                              | `pnpm lint && pnpm typecheck && pnpm test && pnpm build`                          | [x]    |
| 43  | Banco de produção no Neon       | Sim          | Projeto em São Paulo, migrations e seed aplicados na conexão direct; credenciais pooled separadas                                                                                  | `pnpm db:migrate` + `pnpm seed` + contagem de perfis publicados                   | [x]    |
| 44  | Primeiro deploy na Vercel       | Sim          | Projeto importado, Node 24, env vars de Production e deploy concluído                                                                                                              | `/api/health`, `/bruce-wayne`, `/explore` e login demo                            | [x]    |
| 45  | PDF em produção                 | Sim          | `/api/pdf/<slug>` renderizando com Chromium serverless; cold start e limite por instância observados                                                                               | `GET /api/pdf/bruce-wayne` → 200 `application/pdf` com PDF válido                 | [x]    |
| 46  | E-mail transacional em produção | Sim          | SMTP do Resend configurado na Vercel e fluxos de verificação e reset entregues via `onboarding@resend.dev` (sem domínio; só entrega ao dono)                                       | cadastro real recebe verificação + reset de senha                                 | [x]    |
| 47  | Domínio final e SEO             | Sim          | URL de produção da Vercel confirmada em `NEXT_PUBLIC_APP_URL`/`BETTER_AUTH_URL`; canonical, OG, JSON-LD, sitemap, robots e login demo conferidos; GitHub OAuth opcional desativado | canonical/OG/JSON-LD/sitemap/robots na URL final + login demo                     | [x]    |
| 48  | Domínio próprio e e-mail        | Não          | Domínio próprio registrado e adicionado à Vercel, verificado no Resend com `SMTP_FROM` próprio, URLs e callback OAuth atualizados                                                  | canonical/OG no domínio próprio + signup/reset de não-dono com Resend `delivered` | [ ]    |

**Decisões fechadas (2026-12-16):** Vercel Hobby para o app, Neon em São Paulo e Resend no free tier;
PDF via `puppeteer-core` + `@sparticuz/chromium` (não Playwright); SMTP auth opcional para preservar
o Mailpit local; Node 24 fixado em `engines`; domínio próprio opcional. Sem domínio verificado no
Resend, o cadastro por e-mail fica limitado e o demo usa a conta seed do Bruce.

**Atualização (2026-12-20):** sem domínio registrado, a task 46 foi validada com o remetente de teste `onboarding@resend.dev` (entrega só para o endereço dono da conta Resend); a verificação do domínio no Resend, a troca do `SMTP_FROM` e o teste de cadastro/reset com endereço de terceiro (Resend `delivered`) passam para a task 47 (remapeado para a task 48 em 2026-12-24).

**Atualização (2026-12-24):** a tentativa de domínio grátis via is-a.dev (PR #66844, `dracarys.is-a.dev`) foi negada por não ser relacionada a desenvolvimento de software; o domínio pendente foi removido da Vercel e o Resend rejeita domínios públicos gratuitos. A task 47 foi encerrada na URL `https://foliocraft-seven.vercel.app` (envs, canonical/OG/JSON-LD, sitemap/robots e login demo conferidos); a parte de domínio próprio e e-mail assumida em 2026-12-20 passa para a task 48, que depende de um domínio próprio registrado.

## Fase UI do editor (histórico, concluída)

Fase concluída **antes da Task 3**. Cada linha foi uma task de um componente: o código nasceu com dados mockados (fixtures locais) e foi ligado às queries reais na Task 7. Ao fim de cada task o servidor era deixado de pé + screenshot e a execução parava; `Status [x]` só entrava com autorização explícita.

> **Reconciliação (2026-11-29):** as linhas 2 e 6 estavam sem `[x]` por atraso de bookkeeping; ambas já estavam implementadas e foram fechadas. O código da Task 6 (`feat(portfolio)`) é usado pelas Tasks 7–15.

| #     | Componente                                | Ref. Figma       | Implementada | Gate                                       | Status |
| ----- | ----------------------------------------- | ---------------- | ------------ | ------------------------------------------ | ------ |
| UI-1  | Header + scaffold `/dashboard`            | `1:180`          | Sim          | `pnpm lint && pnpm typecheck && pnpm test` | [x]    |
| UI-2  | Menu de abas                              | `1:205`          | Sim          | idem                                       | [x]    |
| UI-3  | Área de conteúdo + troca de aba           | `1:226`          | Sim          | idem                                       | [x]    |
| UI-4  | Barra de ações fixa                       | `1:305`          | Sim          | idem                                       | [x]    |
| UI-5  | Painel de preview (toolbar + browser)     | `1:320`, `1:337` | Sim          | idem                                       | [x]    |
| UI-6  | Aba Perfil                                | `1:227`          | Sim          | idem                                       | [x]    |
| UI-7  | Aba Experiência + helper primeiro emprego | `8:873`, `8:890` | Sim          | idem                                       | [x]    |
| UI-8  | Aba Projetos                              | `8:555`          | Sim          | idem                                       | [x]    |
| UI-9  | Aba Skills                                | `7:296`          | Sim          | idem                                       | [x]    |
| UI-10 | Aba Aparência                             | `8:1166`         | Sim          | idem                                       | [x]    |

**Task 3–15:** concluídas depois da fase de UI; o quadro de progresso acima reflete o estado final, com todas as linhas `Sim / [x]`.

## Gates

- **Pre-commit (Lefthook):** `biome check --write` nos staged + `tsc --noEmit`.
- **Pre-push:** `vitest run`.
- **Commit-msg:** commitlint (Conventional Commits, inglês, minúsculo, imperativo).
- **Task:** o gate da tabela + commit `type(scope): ...`.
- **Nunca** commitar com teste vermelho, `test.only` ou `console.log` de debug.

## Review Focus (checado na Task 15, testado na task dona)

- [x] Slug hostil (reservado/tomado/acento/reclaim) → erro de campo, sem 500 nem duplicata.
- [x] Rascunho não vaza por `/[slug]`, `/[slug]/print` nem `/api/pdf/[slug]`; slug antigo de rascunho não redireciona.
- [x] Markup escapado em nome/bio/descrições; URLs só `http(s)`; JSON-LD com `<` escapado.
- [x] PDF: Chromium ausente → 503; perfil vazio → PDF válido; browser reutilizado.
- [x] Conteúdo extremo: zero seções, 100 skills, bio longa, nome de 1 palavra/vazio.
- [x] Preview, página pública e PDF renderizam o mesmo template e as mesmas CSS vars.

## Definition of Done (por task)

- [ ] Passos do plano executados (falha → implementação → verde).
- [ ] Testes novos co-localizados, nomes `should ...`.
- [ ] Gate da task verde.
- [ ] Nenhuma regra de validação duplicada fora do Zod.
- [ ] Nenhum hex/fonte hardcoded fora dos tokens.
- [ ] Commit atômico com mensagem Conventional.
- [ ] Na fase de UI: screenshot entregue e autorização registrada antes da próxima task.
- [ ] Task marcada neste board.

## Bloqueios conhecidos

- **Node/pnpm:** o ambiente ativo (`node@26`) não fornece pnpm; a task 1 fixa Node 24 via `mise` (fallback `node@25.2.1`, que já tem o shim).
- **Figma v0:** layout em ajuste; as telas de aba (`8:824`, `8:506`, `7:209`, `8:1116`) são conteúdo isolado a 791px — o layout real é a `home` (`1:177`, 1056 + 864). Re-ler antes de cada task de UI e das tasks 2, 6–9 e 12, e usar `design_diff` contra `.figwright/snapshots/`; nunca medir por screenshot.
- **Deploy:** caminho Vercel planejado nas tasks 39–48; o container continua documentado em `OPERATIONS.md`.
