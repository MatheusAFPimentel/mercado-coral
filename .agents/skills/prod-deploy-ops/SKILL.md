---
name: prod-deploy-ops
description: >-
  Operational runbook for Mercado Coral (ScoutCoral) production deployment,
  CI/CD checks, Neon PostgreSQL migrations, Render Free latency/warmup, and
  Cloudflare Pages. Use when deploying changes, analyzing diffs before push,
  debugging CI test failures, or verifying production health.
---

# Deploy & Produção — Mercado Coral (`Dante`)

Runbook oficial para validação, subida para produção e diagnóstico de CI/CD.

## Arquitetura em Produção
- **Frontend (Cloudflare Pages):** `https://mercado-coral.pages.dev/`
  - Root `frontend`, build `npm run build`, output `dist`, `VITE_API_BASE_URL=https://scoutcoral-api.onrender.com`.
  - Headers de segurança e rewrite SPA em `frontend/public/_headers` e `frontend/public/_redirects`.
- **Backend (Render Free — Docker Java 21):** `https://scoutcoral-api.onrender.com`
  - Blueprint `render.yaml` (`backend-java/Dockerfile`, `SPRING_PROFILES_ACTIVE=prod`, `server.port=${PORT:8080}`).
  - Cache em memória (`MarketSnapshot` + `SquadAnalysisService`, `app.cache.market-ttl-seconds: 3600` em `prod`, `0` em `dev`/testes) + pré-aquecimento no `ApplicationReadyEvent` + GZIP.
- **Banco (Neon PostgreSQL):** projeto `morning-field-29674294` (branch `production`, `V1`–`V36`).
- **Keep-Alive:** `cron-job.org` a cada 10 min em `GET /api/v1/health` (leve, sem `?db=true`, para manter o Render acordado sem impedir o *scale-to-zero* do Neon).

## Checklist de Subida (Push para `main`)
1. **Conferir alterações (`git status -s` / `git diff --stat`):**
   - Se o usuário pediu para *analisar antes de subir*, explicar o diff e aguardar aprovação antes de commitar/dar push.
   - Nunca commitar `.env`, `.neon` ou imprimir senhas/connection strings no chat.
2. **Validar localmente antes do push:**
   - Se `backend-java/` mudou: `Push-Location backend-java; mvn -q test`
   - Se `frontend/` mudou: `Push-Location frontend; npm run build`
3. **Commit & Push:**
   - Enviar para `origin main` (`git push origin main`).
   - O CI (`.github/workflows/ci.yml`) usa `dorny/paths-filter@v3` + `concurrency` e roda `Production Smoke Test` após push na `main` (`/api/v1/health?db=true`, `/api/v1/clubs/focus` e `https://mercado-coral.pages.dev/`).

## Diagnóstico Rápido de Falhas
- **Teste passa no Windows e falha no CI Linux (`ubuntu-latest`):**
  - Reproduzir ordem alfabética do Surefire e fuso UTC localmente:
    `mvn -B test '-Dtest=TestA,TestB' '-Dsurefire.runOrder=alphabetical' '-DargLine=-Duser.timezone=UTC'`
  - Garantir `@Transactional` em testes `@SpringBootTest` + `MockMvc` que escrevem no H2 compartilhado.
- **Site em produção tentando chamar `/api/v1/...` no domínio do Pages:**
  - Conferir `VITE_API_BASE_URL` no Cloudflare Pages e `frontend/src/api/client.ts`.
- **Lentidão ou erro de banco após reset de senha no Neon:**
  - Atualizar `DATABASE_PASSWORD` no **Render → Environment**, `DATABASE_URL` nos Secrets do GitHub Actions (`sync-market-data.yml`) e `.env` local.
