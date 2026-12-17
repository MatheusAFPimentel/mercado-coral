# SPEC-020 — Sprint 17: Blindagem AppSec, 404, SEO, LGPD/Analytics, Performance & Playwright E2E + CI

- **Status:** APROVADA (Ênio — Tech Lead & SDD | Rildo — AppSec | Douglas — FinOps)
- **Sprint:** 17 (Pré-Go-Live — sem deploy em nuvem ainda; deploy fica na Sprint 18)
- **Objetivo:** Resolver 100% dos bloqueadores de segurança levantados pelo Rildo (`VULN-01`, `VULN-02`, `VULN-03`, `application-prod.yml`) e entregar todos os itens essenciais de prontidão para produção pública (404 customizada, SEO/Open Graph/Twitter Cards, `robots.txt`/`sitemap.xml`, LGPD + Analytics opcional com consentimento, code-splitting de performance, Dockerfile, GitHub Actions CI e suíte Playwright E2E).

---

## 1. Backend & AppSec (`backend-java/` + `.github/workflows/ci.yml`) — Responsável: Aldo

### 1.1. `VULN-01` — RBAC (`ROLE_ADMIN`) em `club_needs`
- **Problema:** Qualquer usuário autenticado (`ROLE_USER`) conseguia criar, editar ou deletar carências em `POST/PUT/DELETE /api/v1/clubs/{clubId}/needs/**`.
- **Requisitos:**
  1. Em `SecurityConfig`, restringir `POST`, `PUT` e `DELETE` em `/api/v1/clubs/*/needs` e `/api/v1/clubs/*/needs/**` para `.hasRole("ADMIN")`.
  2. `GET /api/v1/clubs/*/needs/**` permanece público (`permitAll()`), pois o ScoutCoral é aberto para leitura (*building in public*).
  3. `/api/v1/shortlists/**` continua disponível para qualquer usuário autenticado (`ROLE_USER` ou `ROLE_ADMIN`), estritamente isolado por `userId` do JWT (verificação de ownership mantida).
  4. Expor o campo `role` (ex.: `"USER"` ou `"ADMIN"`) no DTO de usuário retornado por `/api/v1/auth/login`, `/api/v1/auth/register` e `/api/v1/auth/me` (usando o papel salvo na tabela `users`, padrão `"USER"`).
  5. Novos cadastros via `/api/v1/auth/register` SEMPRE recebem `ROLE_USER` (nunca aceitar `role` vindo do cliente — proteção contra Mass Assignment).

### 1.2. `VULN-02` — Rate Limiting em `/api/v1/auth/*`
- **Requisitos:**
  1. Implementar `AuthRateLimitFilter` (OncePerRequestFilter in-memory thread-safe com janela deslizante/fixa por IP do cliente, respeitando `X-Forwarded-For` de forma segura pegando o primeiro IP apenas quando configurado ou `request.getRemoteAddr()`).
  2. Limite padrão para `/api/v1/auth/login` e `/api/v1/auth/register`: `10` requisições por minuto por IP (configurável via `app.security.rate-limit.enabled=true`, `app.security.rate-limit.auth-max-requests=10`, `app.security.rate-limit.window-seconds=60`).
  3. Ao exceder, retornar HTTP `429 Too Many Requests` em formato RFC 7807 (`application/problem+json` com `title`, `status`, `detail`, `Retry-After` header).
  4. Incluir limpeza periódica / limite de entradas no mapa em memória para evitar vazamento de memória (DoS por muitos IPs).
  5. Em testes existentes, permitir desabilitar ou configurar limite alto se necessário, mas criar teste dedicado provando que a 11ª chamada consecutiva no mesmo IP retorna `429`.

### 1.3. `VULN-03` — Equalização de Timing no Login (Anti-Enumeração)
- **Requisitos:**
  1. Em `AuthService.login`, quando o email não existir no banco, executar `passwordEncoder.matches(rawPassword, DUMMY_BCRYPT_HASH)` antes de lançar `InvalidCredentialsException`, igualando o tempo de resposta entre email inexistente e senha incorreta.
  2. Mensagem de erro continua genérica (`"Credenciais inválidas"`).

### 1.4. Perfil de Produção (`application-prod.yml`) + Hardening + `Dockerfile`
- **Requisitos:**
  1. Criar `backend-java/src/main/resources/application-prod.yml`:
     - `springdoc.api-docs.enabled: false` e `springdoc.swagger-ui.enabled: false`
     - `spring.datasource.url: ${DATABASE_URL}` (PostgreSQL 16)
     - `spring.jpa.open-in-view: false`
     - `app.jwt.secret: ${JWT_SECRET}` (sem fallback inseguro em `prod`)
     - `app.cors.allowed-origins: ${CORS_ALLOWED_ORIGINS:https://scoutcoral.vercel.app}`
     - `server.error.include-stacktrace: never` e `include-message: never`
  2. Em `JwtService` (ou `@PostConstruct` de configuração): quando o perfil ativo incluir `prod`, falhar na inicialização (`IllegalStateException`) se `app.jwt.secret` estiver vazio, for o valor default de dev ou tiver menos de 32 bytes.
  3. Adicionar headers de segurança padrão via Spring Security (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).
  4. Criar `backend-java/Dockerfile` multi-stage (Maven + Eclipse Temurin 21 JRE Alpine, usuário não-root `appuser`, `EXPOSE 8080`) pronto para a Sprint 18.

### 1.5. GitHub Actions CI (`.github/workflows/ci.yml`)
- Criar workflow `.github/workflows/ci.yml` disparado em `push` e `pull_request` na branch `main` com 3 jobs:
  1. `backend-tests`: Java 21 + `mvn -B test` em `backend-java/`
  2. `etl-tests`: Python 3.12 + `pip install -e .[dev]` / `pytest` em `etl-python/`
  3. `frontend-build`: Node 22 + `npm ci` + `npm run build` em `frontend/`

---

## 2. Frontend Go-Live Readiness (`frontend/`) — Responsável: Frederico

### 2.1. Página 404 Customizada (`frontend/src/components/NotFoundPage.tsx`)
- Quando `window.location.pathname` não for `/` (e nem `/index.html`), ou quando o query param `tab` for inválido/desconhecido, renderizar a página 404 com:
  - Identidade visual Tricolor Coral (escudo oficial `/santa-cruz-crest.png`, barra fina branca + coral, tipografia `Barlow Condensed` + `Plus Jakarta Sans`).
  - Mensagem amigável de futebol (*"404 — Bola fora de campo"* / *"Essa página não foi encontrada no ScoutCoral."*).
  - Botão primário **"Voltar para o Raio-X do Elenco"** que restaura a URL para `/` via `window.history.pushState` e abre a aba `squad`.

### 2.2. SEO, Open Graph, Twitter Cards, `robots.txt`, `sitemap.xml` e `vercel.json`
- Atualizar `frontend/index.html`:
  - `<title>ScoutCoral — Inteligência de Mercado & Recrutamento · Santa Cruz FC</title>`
  - `<meta name="description" ...>`
  - `<link rel="canonical" href="https://scoutcoral.com.br/" />` (ou URL configurável)
  - Open Graph: `og:type`, `og:locale` (`pt_BR`), `og:site_name`, `og:title`, `og:description`, `og:image` (`/santa-cruz-crest.png`)
  - Twitter Cards: `twitter:card` (`summary_large_image`), `twitter:title`, `twitter:description`, `twitter:image`
  - `<meta name="theme-color" content="#0B0D10" />`
- Criar `frontend/public/robots.txt` (permitindo rastreio da raiz e apontando para o sitemap).
- Criar `frontend/public/sitemap.xml` (com as abas públicas principais).
- Criar `frontend/vercel.json` com rewrite SPA (`/(.*) -> /index.html`) e headers de segurança (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`).

### 2.3. LGPD & Analytics Opcional com Consentimento
- Criar `frontend/src/components/PrivacyPolicyModal.tsx`:
  - Texto claro e objetivo em português explicando conformidade com a **LGPD**:
    - O que coletamos (apenas nome, e-mail, senha criptografada com BCrypt e sua Shortlist pessoal — se o usuário criar conta).
    - Navegação pública funciona 100% sem cadastro.
    - Cookies/Analytics (Google Analytics 4 só é carregado se você clicar em "Aceitar" no aviso de cookies).
    - Como solicitar exclusão de dados.
- Criar `frontend/src/components/CookieConsentBanner.tsx`:
  - Banner discreto no rodapé inferior (não bloqueia a tela), com botões **"Aceitar"** e **"Recusar"** + link **"Política de Privacidade"**.
  - Salva escolha em `localStorage` (`scoutcoral_cookie_consent`: `"accepted"` | `"rejected"`).
- Criar `frontend/src/utils/analytics.ts`:
  - Só injeta o script do Google Analytics 4 se `import.meta.env.VITE_GA_MEASUREMENT_ID` estiver definido **E** o usuário tiver aceitado cookies.
  - Função `trackPageView(tab)` segura (no-op se sem consentimento ou sem GA ID).
- Adicionar link discreto **"Privacidade (LGPD)"** no rodapé da sidebar para abrir o modal a qualquer momento.

### 2.4. RBAC na Interface (`Metas de Contratação`)
- Atualizar `AuthUser` em `frontend/src/types/scout.ts` para incluir `role?: string`.
- Em `SquadAnalysisPage.tsx`, exibir os botões de criar/editar/excluir metas (`Nova Meta`, `Editar`, `Excluir`) **somente** quando `user?.role === "ADMIN"`. Para visitantes públicos e `ROLE_USER`, exibir a lista em modo somente leitura (limpo, sem botões que dariam `403`).

### 2.5. Performance (Code-Splitting)
- Em `frontend/src/App.tsx`, carregar via `React.lazy` + `Suspense` (com fallback skeleton limpo) as páginas secundárias: `ScoutingRadarPage`, `PlayerComparePage`, `HeadToHeadComparePage`, `ShortlistPage` (mantendo `SquadAnalysisPage` no bundle inicial para LCP rápido!).

### 2.6. Suíte Playwright E2E (`frontend/e2e/smoke.spec.ts`)
- Adicionar `@playwright/test` como `devDependency` em `frontend/package.json` + script `"test:e2e": "playwright test"`.
- Criar `frontend/playwright.config.ts` apontando para `http://localhost:5173`.
- Criar `frontend/e2e/smoke.spec.ts` validando:
  1. Carregamento do Raio-X do Elenco (Campinho + troca de formação + clique em titular abrindo Parecer de Titularidade).
  2. Navegação para o Radar de Mercado (filtro de posição + Quick View Drawer).
  3. Rota inválida `/pagina-inexistente` renderizando a página 404 Tricolor + retorno para o Raio-X.
  4. Abertura do modal de Política de Privacidade (LGPD) e interação com o banner de cookies.

---

## 3. Critérios de Aceitação
1. `mvn test` em `backend-java/` 100% verde (incluindo testes de `403` para `ROLE_USER` em `club_needs`, `429` no rate limit de `/api/v1/auth/login` e login timing/invalid credentials).
2. `npm run build` em `frontend/` com 0 erros e chunks separados gerados no `dist/assets/`.
3. Validação ao vivo no navegador (Plinio): 404 funcional, LGPD/cookies funcional, `Metas de Contratação` sem botões de edição para visitante, e 0 erros de console/HTTP nas telas principais.
