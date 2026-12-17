# ScoutCoral — Estado Atual do Projeto & Documentação Consolidada

**Última atualização:** 2026-12-17 (Sprint 17 — `SPEC-020` concluída)  
**Foco atual:** MVP *Building in Public* focado no **Santa Cruz FC (Série B 2027)** com **100% de transparência de dados** (zero métricas inventadas).  
**Workspace Antigravity:** `scout-coral.code-workspace` (pasta raiz `C:\Users\mathe\.gemini\antigravity\scratch\scout-coral`).

---

## 1. Arquitetura & Stack
| Camada | Pasta | Tecnologias | Papel |
| :--- | :--- | :--- | :--- |
| **Backend API** | `backend-java/` | Java 21, Spring Boot 3.4, Spring Data JPA, Spring Security (JWT HS256 + BCrypt), Flyway, OpenAPI/Swagger | Motor de `FitScore`, diagnóstico multi-temporada do elenco, percentis reais da Série B, arquétipo tático, busca rápida no Radar, auth público e API REST RFC 7807. |
| **Frontend SaaS** | `frontend/` | React 18, TypeScript, Vite, Tailwind CSS 4, Lucide Icons | AppShell em 3 passos, Campinho Protagonista + Simulador `Elenco Atual × XI Projetado`, Radar Unificado (Busca + Lista + Gráfico de Quadrantes), Dossiê Executivo PDF (`@media print`), Shortlist pessoal e Login público. |
| **ETL & Dados** | `etl-python/` | Python 3.13, `httpx`, `psycopg`, `pytest` | Ingestão real da **API-Football v3**, normalização de posições, extração dos 9 KPIs modernos e geração de migrações/cargas idempotentes. |
| **Banco de Dados** | `docker-compose.yml` + Flyway `V1`–`V20` | H2 (modo PostgreSQL local) / PostgreSQL 16 (produção) | Tabelas normalizadas com proveniência explícita, `users` com `role` RBAC (`V20`), Shortlist privada + `video_url` (`V11`/`V18`), recém-contratados (`V16`/`V19`), Base Sub-20 (`V16`), Mercado Sul-Americano (`V17`) e DM/Lesões reais (`V18`). |

---

## 2. Inventário Real de Dados no Sistema (`V1` a `V13` — Zero Dados Inventados)
- **Elenco 2027 do Santa Cruz FC (`V4` + `V6` + `V7` + `V8` + `V10`):**
  - **18 atletas reais** apurados em fontes públicas (`Matheus Albino` marcado `Oficial`; demais 17 marcados `Imprensa / Notícia`).
  - **17 de 18 atletas enriquecidos** com estatísticas oficiais reais de **2025/2026** + **KPIs modernos** da API-Football v3 (incluindo ligas nacionais e exterior: Japão J2, Turquia Süper Lig, Bulgária First League). Apenas **Gabriel Souza** segue sem minutos oficiais na API (recebeu bio oficial sem inventar stats).
- **Universo de Mercado Unificado no Radar (`~1.180 atletas reais oficiais`):**
  - **Série B 2026 (`V5` + `V6` + `V8`):** **755 atletas reais** (20 clubes, 44 páginas completas da API-Football) com os **9 KPIs modernos**.
  - **Série A 2026 (`V9` + `SPEC-010`):** **371 atletas reais** (88 alvos acessíveis por padrão com `Filtrar estrelas da Série A` ativo), bônus de divisão superior (`1.15x`) e curva justa de minutagem.
  - **Série C (`V9` + `V13`):** **54 destaques reais** — **8 de 54** atualizados na `V13` com jogos profissionais reais de **2026** (preservando 2025 no histórico `prev_season_*`); os outros **46** seguem explicitamente com dados oficiais de **2025** (sem inventar números).
- **Dados não públicos:** salário (`Prateleira`) e data de contrato ficam `NULL` (`Não divulgado`) — **nunca** entram como nota falsa no `FitScore`, e filtros sem dado público (`Só Livres / Pré-Contrato` e `Situação Contratual`) foram removidos na `SPEC-012`.

---

## 3. Funcionalidades Entregues (`SPEC-001` a `SPEC-012`)
1. **1. Raio-X do Elenco (`SquadAnalysisPage` + `SquadPitchView`):**
   - **4 sub-abas limpas:** `Campinho & Profundidade` (padrão, com alternância `Time Atual | Simular Reforços`, formações `4-3-3` / `4-2-3-1` e matriz de profundidade), `Carências por Setor`, `Elenco Atual (18)` (busca por nome, `"Origem do Dado"` e histórico `2025`) e `Metas de Contratação` (CRUD `Nova Meta` / `Editar meta` / `Excluir meta` + sugestões automáticas do Raio-X para carências altas).
   - KPI de topo honesto (`Nota Média do Elenco` no lugar de `Contratos Vencendo: 0`) e régua multi-temporada (`2025 + 2026`).
2. **2. Radar de Mercado Unificado (`ScoutingRadarPage` + `RadarScatterChart`):**
   - Pesquisa única nos **~1.180 atletas reais** com busca rápida por nome/clube, 4 botões de escopo (`Todo o Mercado`, `Série B 2026`, `Oportunidades Série A 2026`, `Destaques Série C`), toggle **`Filtrar estrelas da Série A`** (ativo por padrão) e **286 volantes `VOL`** via perfil defensivo.
   - **4 Perfis de Busca** (`Equilibrado`, `Titular Imediato`, `Custo-Benefício`, `Potencial Sub-25`) + gaveta `Mais filtros` sem filtros mortos de contrato.
   - **Modo Lista (Cards Executivos)** e **Modo Gráfico de Quadrantes (SVG puro)** com rótulos curtos (`Gols + Assist.`, `/ jogo` + tooltips `?`) e FitScore explicável.
3. **Comparativo 1×1, 3 Vias (`A × B × Titular`) & Dossiê PDF (`PlayerComparePage` + `HeadToHeadComparePage`):**
   - Propaga `?position=` (ex.: `VOL`) do Radar para comparar contra o titular correto daquela função (`Fernandinho` para `VOL`) com `FitScore` idêntico ao Radar.
   - KPIs Modernos com Percentis Reais da Série B, Arquétipo Tático, Veredito em 3 colunas e exportação PDF A4.
4. **3. Shortlist Pessoal, Campos Privados & Caderno de Janela (`ShortlistPage` + `AuthModal`):**
   - Leitura 100% aberta (*Building in Public*); login JWT HS256 + BCrypt para shortlist privada com faixa salarial consultada, estágio da negociação (`V11`) e impressão do Caderno de Janela PDF com opt-in de privacidade.

---

## 4. Como Rodar Localmente
- **Backend Java (`http://localhost:8080` · Swagger: `/swagger-ui.html`):**
  ```powershell
  cd backend-java
  mvn spring-boot:run
  ```
- **Frontend React (`http://localhost:5173`):**
  ```powershell
  cd frontend
  npm run dev
  ```
- **Testes automatizados (última bateria 100% verde):**
  - Backend Java: `mvn test` → **51/51 passaram** (incluindo RBAC `403`, Rate Limiting `429`, BCrypt timing equalization e validação de `JWT_SECRET` em `prod`)
  - ETL Python: `.\.venv\Scripts\pytest.exe -v` → **25/25 passaram**
  - Frontend: `npm run build` (`tsc -b && vite build`) → **0 erros** (code-splitting ativo em 6 chunks) + suíte E2E Playwright (`frontend/e2e/smoke.spec.ts`)
  - CI: `.github/workflows/ci.yml` configurado (Java 21 + Python 3.12 + Node 22)

---

## 5. Governança da Equipe (8 Agentes em `AGENTS.md` e `.agents/skills/`)
- **Ênio** (Tech Lead / SDD), **Rildo** (AppSec), **Loraynne** (PM Futebol), **Aldo** (Backend/Dados), **Frederico** (Frontend), **Clara** (UX/UI), **Plinio** (QA Padrão Diretor de Futebol), **Douglas** (FinOps / Eficiência de Tokens).

---

## 6. Checklist para a Sprint 18 (Go-Live em Produção)
- [x] **RBAC em `club_needs` (`VULN-01`):** `POST/PUT/DELETE` restritos a `ROLE_ADMIN` + UI somente leitura para visitantes (`V20`, Sprint 17).
- [x] **Rate Limiting em `/api/v1/auth/*` (`VULN-02`):** `AuthRateLimitFilter` retornando `429` RFC 7807 (Sprint 17).
- [x] **Anti-enumeração no login (`VULN-03`):** equalização BCrypt em `AuthService.login` (Sprint 17).
- [x] **Perfil `prod` + `Dockerfile` + CI + 404 + SEO + LGPD/Analytics + Code-Splitting + Playwright E2E** (Sprint 17).
- [ ] **ROTACIONAR `API_FOOTBALL_KEY`** no painel da API-Sports (fazer na Sprint 18 e salvar apenas no `.env` local / Secrets da nuvem).
- [ ] **Deploy em Nuvem:** PostgreSQL 16 (Neon/Supabase) + Backend Docker (Render/Railway) + Frontend (Vercel) + domínio/HTTPS.
- [ ] **Auditoria PageSpeed Insights** (`pagespeed.web.dev`) no link público (Desktop + Mobile).
