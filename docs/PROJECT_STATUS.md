# ScoutCoral — Estado Atual do Projeto & Documentação Consolidada

**Última atualização:** 2026-12-16  
**Foco atual:** MVP *Building in Public* focado no **Santa Cruz FC (Temporada 2027)** com **100% de transparência de dados** (zero métricas inventadas).  
**Workspace Antigravity:** `scout-coral.code-workspace` (pasta raiz `C:\Users\mathe\.gemini\antigravity\scratch\scout-coral`).

---

## 1. Arquitetura & Stack
| Camada | Pasta | Tecnologias | Papel |
| :--- | :--- | :--- | :--- |
| **Backend API** | `backend-java/` | Java 21, Spring Boot 3.4, Spring Data JPA, Spring Security (JWT HS256 + BCrypt), Flyway, OpenAPI/Swagger | Motor de `FitScore`, diagnóstico multi-temporada do elenco, percentis reais da Série B, arquétipo tático, busca rápida no Radar, auth público e API REST RFC 7807. |
| **Frontend SaaS** | `frontend/` | React 18, TypeScript, Vite, Tailwind CSS 4, Lucide Icons | AppShell em 3 passos, Campinho Protagonista + Simulador `Elenco Atual × XI Projetado`, Radar Unificado (Busca + Lista + Gráfico de Quadrantes), Dossiê Executivo PDF (`@media print`), Shortlist pessoal e Login público. |
| **ETL & Dados** | `etl-python/` | Python 3.13, `httpx`, `psycopg`, `pytest` | Ingestão real da **API-Football v3**, normalização de posições, extração dos 9 KPIs modernos e geração de migrações/cargas idempotentes. |
| **Banco de Dados** | `docker-compose.yml` + Flyway `V1`–`V11` | H2 (modo PostgreSQL local) / PostgreSQL 16 (produção) | 11 tabelas normalizadas com proveniência explícita (`data_confidence`, `data_source`, `source_note`), `users` e campos privados de negociação na Shortlist (`V11`). |

---

## 2. Inventário Real de Dados no Sistema (`V1` a `V10` — Zero Dados Inventados)
- **Elenco 2027 do Santa Cruz FC (`V4` + `V6` + `V7` + `V8` + `V10`):**
  - **18 atletas reais** apurados em fontes públicas (`Matheus Albino` marcado `Oficial`; demais 17 marcados `Imprensa / Notícia`).
  - **17 de 18 atletas enriquecidos** com estatísticas oficiais reais de **2025/2026** + **KPIs modernos** da API-Football v3 (incluindo ligas nacionais e exterior: Japão J2, Turquia Süper Lig, Bulgária First League). Apenas **Gabriel Souza** segue sem minutos oficiais na API (recebeu bio oficial sem inventar stats).
- **Universo de Mercado Unificado no Radar (`~1.180 atletas reais oficiais`):**
  - **Série B 2026 (`V5` + `V6` + `V8`):** **755 atletas reais** (20 clubes, 44 páginas completas da API-Football) com os **9 KPIs modernos**.
  - **Série A 2026 (`V9`):** **371 alvos reais de empréstimo / pouco espaço** (20 clubes, 45 páginas) com bônus de divisão superior (`1.15x`) e curva justa de minutagem.
  - **Série C 2025 (`V9`):** **54 destaques reais** (11 clubes, marcados explicitamente como **`Temporada 2025`**).
- **Dados não públicos:** salário (`Prateleira`) e data de contrato ficam `NULL` (`Não divulgado`) — **nunca** entram como nota falsa no `FitScore` (peso redistribuído automaticamente para `100%` nos eixos reais).

---

## 3. Funcionalidades Entregues (SPEC-001 a SPEC-008)
1. **1. Raio-X do Elenco (`SquadAnalysisPage` + `SquadPitchView`):**
   - **4 sub-abas limpas:** `Carências por Setor`, `Campinho & Profundidade` (formações `4-3-3` / `4-2-3-1` + matriz de bolinhas vs. mínimo recomendado), `Elenco Atual (18)` (com busca por nome, coluna `"Origem do Dado"` e histórico `2025`) e `Metas de Contratação` (CRUD completo).
   - **Régua multi-temporada (`2025 + 2026`):** evita falsos alarmes de `"Sem titular consolidado"` em atletas com histórico comprovado em 2025 (ex.: Matheus Albino — `55J · 5.072'` em 2025).
2. **2. Radar de Mercado Unificado (`ScoutingRadarPage` + `RadarScatterChart`):**
   - Pesquisa única nos **~1.180 atletas reais** com 4 botões de escopo (`Todo o Mercado`, `Série B 2026`, `Oportunidades Série A 2026`, `Destaques Série C 2025`).
   - **Atalhos Rápidos (Pílulas de Intenção com contadores ao vivo):** `Posições carentes do Santa`, `Joias Sub-23`, `Empréstimo Série A`, `Titulares absolutos ≥75%`, `Destaques Série C 2025`.
   - **4 Perfis de Busca** (`Equilibrado`, `Titular Imediato`, `Oportunidade / Pré-Contrato`, `Potencial Sub-25`) + gaveta retrátil `Mais filtros`.
   - **Modo Lista (Cards Executivos):** leitura concreta de scout por posição, 4 métricas adaptadas à posição em português (`/ jogo` + tooltips `?`), e FitScore explicável direto no card (mini-barras + `Puxou para cima` / `Segurou a nota`).
   - **Modo Gráfico de Quadrantes (SVG puro):** 3 lentes executivas (*Joga sempre e joga bem*, *Jovem e já pronto*, *Oportunidade Série A*) com preview clicável.
3. **Comparativo & Dossiê Executivo de Diretoria (`PlayerComparePage`):**
   - **Leitura do Scout + Motivo do Fit**, barras proporcionais do FitScore (sem barras falsas de orçamento/contrato), **KPIs Modernos na Função** com **Percentis Reais da Série B** (`Top 12% entre zagueiros da Série B`), **Perfil Tático (Arquétipo em 2 barras)**, tabela comparativa com deltas coloridos vs. titular do Santa Cruz, **Veredito Executivo em 3 colunas** e botão **"Exportar Dossiê (PDF)"** em 1 página A4 limpa.
4. **3. Shortlist Pessoal & Login Público (`ShortlistPage` + `AuthModal`):**
   - Leitura 100% aberta para visitantes (*Building in Public*); cadastro/login público (JWT HS256 + BCrypt) para salvar shortlist privada isolada por `user_id`, com filtros de status, edição inline e remoção segura.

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
  - Backend Java: `mvn test` → **24/24 passaram**
  - ETL Python: `.\.venv\Scripts\pytest.exe -v` → **15/15 passaram**
  - Frontend: `npm run build` (`tsc -b && vite build`) → **0 erros**

---

## 5. Governança da Equipe (7 Agentes em `AGENTS.md` e `.agents/skills/`)
- **Ênio** (Tech Lead / SDD), **Rildo** (AppSec), **Loraynne** (PM Futebol), **Aldo** (Backend/Dados), **Frederico** (Frontend/UX), **Plinio** (QA Padrão Diretor de Futebol), **Douglas** (FinOps / Eficiência de Tokens).

---

## 6. Pendências Antes de Publicar na Internet (Checklist Pré-Deploy Rildo)
1. **ROTACIONAR `API_FOOTBALL_KEY`** no painel da API-Sports (a chave atual passou pelo histórico de chat).
2. **RBAC em `club_needs` (`VULN-01`):** restringir `POST/PUT/DELETE /api/v1/clubs/*/needs/**` a `ROLE_ADMIN`.
3. **Rate Limiting em `/api/v1/auth/*` (`VULN-02`)** + equalização de timing BCrypt (`VULN-03`).
4. **Ambiente de Produção:** criar `application-prod.yml` (Swagger desabilitado, `JWT_SECRET` forte ≥ 32 bytes, CORS no domínio público), `Dockerfile` e banco **PostgreSQL 16 gerenciado** (Neon/Supabase) + frontend na Vercel/Cloudflare Pages.
5. **Próximas evoluções opcionais de produto:** Comparador **Jogador A × Jogador B** lado a lado + integração gratuita do **CBF BID** (contratos oficiais) e/ou **Transfermarkt** (valor de mercado/pé dominante).
