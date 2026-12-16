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
| **Banco de Dados** | `docker-compose.yml` + Flyway `V1`–`V15` | H2 (modo PostgreSQL local) / PostgreSQL 16 (produção) | 11 tabelas normalizadas com proveniência explícita (`data_confidence`, `data_source`, `source_note`), `users`, campos privados na Shortlist (`V11`), higienização UTF-8/espaços (`V12`–`V14`), refresh 2026 da Série C (`V13`) e expansão Série C + Estaduais 2026 (`V15`). |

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
  - Backend Java: `mvn test` → **37/37 passaram**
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
