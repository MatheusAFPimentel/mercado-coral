# Plano de Subida em Produção (PRD) — Mercado Coral

## Objetivo
Preparar e executar a subida segura do **Mercado Coral** para produção (PRD) saindo do ambiente local (`H2` em memória + `localhost`) para uma arquitetura gerenciada:
- **Banco de dados:** PostgreSQL 16 gerenciado (Supabase ou Neon) com validação das 33 migrations Flyway (`V1`–`V33`).
- **Backend API:** Spring Boot 3.4 (Java 21) via container Docker (`backend-java/Dockerfile`) em PaaS (Render ou Railway) usando o perfil `prod`.
- **Frontend Web:** React + Vite publicado em CDN (Vercel ou Cloudflare Pages) com roteamento SPA, SEO/OpenGraph e LGPD configurados para o domínio real.
- **Autenticação:** JWT forte (`>= 32 bytes`) + Google OAuth (`GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID`) + Rate Limiting ativo.

```mermaid
flowchart LR
    U["Torcida / Usuários"] --> FE["Frontend CDN (Vercel / Cloudflare)"]
    FE -->|"HTTPS + CORS"| BE["Backend Spring Boot (Render / Railway)"]
    BE -->|"SSL + Pool Hikari"| DB["PostgreSQL 16 (Supabase / Neon)"]
    ETL["etl-python (Sync Local/CI)"] -->|"Upsert Idempotente"| DB
```

---

## Decisões Pendentes Antes de Executar
1. **Provedor de Banco PostgreSQL 16:** **Supabase** (recomendado) ou **Neon**.
2. **Hospedagem do Backend (Docker Java 21):** **Render** (Blueprint `render.yaml`) ou **Railway**.
3. **Hospedagem do Frontend (Vite):** **Vercel** (recomendado) ou **Cloudflare Pages**.
4. **Domínio:** domínio próprio ou subdomínio gratuito (ex.: `scoutcoral.vercel.app`).
5. **Google OAuth:** ativar já na subida (criando OAuth 2.0 Web Client ID no Google Cloud Console) ou subir primeiro com e-mail/senha.

---

## Segurança Obrigatória Antes do Go-Live
- **Nunca** expor `API_FOOTBALL_KEY` no frontend (`VITE_*`); ela fica apenas no `.env` local/CI do `etl-python`.
- Gerar um `JWT_SECRET` aleatório de pelo menos 32 bytes (`require-strong-secret: true` no perfil `prod`).
- Promover admins diretamente no banco (`UPDATE users SET role = 'ADMIN' ...`) caso queira gerenciar `club_needs` via API em produção.

---

## Alterações Planejadas no Repositório

### 1. Compatibilidade PostgreSQL (`V1`–`V31`) & Config de Produção Backend
- **`backend-java/src/main/resources/application-prod.yml`:** garantir `spring.flyway.enabled: true`, pool Hikari dimensionado (`maximum-pool-size: 5`, `minimum-idle: 1`) e suporte a `GOOGLE_CLIENT_ID` via variável de ambiente.
- **`backend-java/src/main/resources/db/migration/V1..V31`:** auditar todas as 31 migrations contra dialeto estrito do PostgreSQL 16.

### 2. Configuração de Deploy Backend & Frontend
- **`render.yaml` [NEW]:** Blueprint do Render apontando para `backend-java/Dockerfile`, `SPRING_PROFILES_ACTIVE=prod`, healthcheck e placeholders das variáveis secretas.
- **`frontend/vercel.json` [NEW]:** rewrites SPA (`/(.*) -> /index.html`) e headers de segurança (`X-Content-Type-Options`, `Referrer-Policy`).
- **`frontend/public/sitemap.xml`, `robots.txt` e `frontend/index.html`:** atualizar URLs canônicas e Open Graph para o domínio final.
- **`.env.example`:** documentar `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `GOOGLE_CLIENT_ID`, `VITE_API_BASE_URL` e `VITE_GOOGLE_CLIENT_ID`.

---

## Plano de Verificação
1. **Backend:** `mvn -q test` (84 testes) + validação de `V1`–`V33` contra PostgreSQL 16 real (`--spring.profiles.active=prod`).
2. **Frontend:** `npm run build` (`tsc -b && vite build`).
3. **E2E Staging/PRD:** validar Elenco, Radar, Alvos, Cadastro/Login (e Google se ativo), persistência após reinício do backend, `PageSpeed Insights`, `robots.txt` e `sitemap.xml`.

---

## Keep-Alive & Monitoramento Gratuito (UptimeRobot / cron-job.org)
Como o Render Free hiberna após 15 minutos sem tráfego, o backend expõe um endpoint público ultra-leve (`GET /api/v1/health`, ~50 bytes, valida `SELECT 1` no PostgreSQL).

- **Monitor externo recomendado (sem gastar minutos do GitHub Actions):**
  - **UptimeRobot (Free):** Monitor tipo `HTTP(s)`, URL `https://scoutcoral-api.onrender.com/api/v1/health`, intervalo **5 min**, timeout **60s**, alerta por e-mail.
  - **cron-job.org (Free):** `GET https://scoutcoral-api.onrender.com/api/v1/health`, intervalo **10 min** (`*/10 * * * *`), timeout **60s**.
- **Monitor interno opcional:** `.github/workflows/keep-alive-api.yml` (executa a cada 10 min; em repositórios privados recomenda-se desativá-lo e usar apenas o UptimeRobot/cron-job.org para não consumir a cota de 2.000 min/mês).

## Checklist Obrigatório Pós-Deploy (Antes da Divulgação)
1. **Sincronizar expansões 2027 no banco Neon:**
   - Acessar **GitHub → Actions → `Sync Market & Squad Data (Auto)` → `Run workflow`** e selecionar o modo **`expansion-2027`**.
   - Esse disparo popula Série C 2026 (`75`), Argentina 2ª Divisão (`129`), Uruguai 2ª Divisão (`Segunda División`), Mineiro 2026 e Pernambucano 2026 diretamente no PostgreSQL de produção.
2. **Monitor de disponibilidade (evitar cold start no Render Free):**
   - Configurar UptimeRobot / cron-job.org com método **`GET`** (não `HEAD`) em `https://scoutcoral-api.onrender.com/api/v1/health` (sem `?db=true`) a cada 10 minutos.
