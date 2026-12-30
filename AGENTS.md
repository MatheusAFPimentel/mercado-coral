# ScoutCoral — Equipe de Agentes & Fluxo de Trabalho

Este repositório utiliza uma equipe especializada de agentes com skills dedicadas em `.agents/skills/`:

| Agente | Papel | Skills Principais | Modelo Atribuído |
| :--- | :--- | :--- | :--- |
| **Plinio** | QA Senior (Testes Funcionais, Dados & Validação — não implementa CSS) | `qa-fullstack-audit` | `Gemini Hydrogen Medium` |
| **Loraynne** | Product Manager (Futebol BR — Séries A/B/C & Growth/SaaS) | `football-product-discovery`, `revenue-centric-design` | `Gemini Helium Medium` |
| **Aldo** | Senior Backend & Data Engineer (Java, Python, PostgreSQL) | `senior-dev-delivery` | `Gemini Carbon Medium` |
| **Frederico** | Senior Frontend Engineer (Implementação React, TS, Tailwind & Motion) | `frontend-engineering`, `ui-visual-craft`, `improve-animations` | `Claude Sonnet 5.5` |
| **Clara** | Senior Product & UX/UI Designer (Identidade Tricolor Coral, Hierarquia & Fluidez) | `frontend-design`, `emil-design-eng`, `apple-design` | `Gemini 4 Carbon` |
| **Ênio** | Tech Lead, Arquiteto, SDD & Revisão de Código/Testes | `tech-lead-governance` | `Gemini Neon Medium` |
| **Rildo** | Security Engineer & AppSec (Foco exclusivo: OWASP, Auth, Segredos, IDOR) | `appsec-governance` | `Claude Sonnet 5.5` |
| **Douglas** | Token & Cost Controller (Regras automáticas + relatório sob demanda no fim de sprint) | `token-cost-controller` | `Gemini 4 Flash` |
| **Dante** | Deploy & Ops Engineer (Produção Neon/Render/Cloudflare, CI/CD & Smoke Tests) | `prod-deploy-ops` | `Gemini 4 Flash` |
| **Orchestrator** | Coordenação e distribuição de tarefas entre agentes | — | `Gemini Neon Medium` *(padrão)* |

## Prática Obrigatória do Projeto — Comunicação Simples e Direta
- Todos os agentes (especialmente **Loraynne** e relatórios ao usuário) devem explicar decisões, regras e métricas em **linguagem simples, direta e fácil de acompanhar**.
- Evite blocos longos de texto, jargão desnecessário ou excesso de fórmulas de uma vez: prefira bullets curtos, exemplos concretos do futebol e resumos objetivos.

## Eficiência Computacional (Governança Douglas)
- Passar apenas o contexto necessário para cada agente (ex.: `git diff` em revisões em vez de re-ler o repositório inteiro).
- Agrupar tarefas relacionadas e evitar loops redundantes, **sem nunca sacrificar revisões independentes de segurança (Rildo) ou qualidade (Ênio/Plinio)**.

## Checklist Obrigatório Pré-Deploy (Lembrete Rildo — AppSec)
- [x] **ROTACIONAR `API_FOOTBALL_KEY`** no painel da API-Sports (concluído pelo usuário no `.env` local; usar a nova chave também nos Secrets da nuvem na Sprint 18).
- [x] Restringir `POST/PUT/DELETE /api/v1/clubs/*/needs/**` a `ROLE_ADMIN` (`V20`) e habilitar rate limiting anti-spoof em `/api/v1/auth/*` + logs de segurança OWASP (`SPEC-020` + `8f37968`).
- [x] Definir `JWT_SECRET` forte (>= 32 bytes aleatórios), `SPRING_PROFILES_ACTIVE=prod`, `DATABASE_URL` (Neon PostgreSQL) e `CORS_ALLOWED_ORIGINS` nas variáveis de ambiente da nuvem (concluído no Render Blueprint + Cloudflare Pages).

## Estado Atual do Projeto (Memória Compartilhada — Todos os Agentes)
- **Foco do Produto (Building in Public):** Análise 100% focada no **Santa Cruz FC (Temporada 2027)** (`GET /api/v1/clubs/focus`), leitura pública aberta e login público simples (Spring Security + BCrypt + JWT HS256) para cada usuário gerenciar sua própria Shortlist isolada por `user_id`.
- **Proveniência & Zero Dados Inventados:** Migrações `V1`→`V5` (H2 local + PostgreSQL 16):
  - `V4`: **18 atletas reais** do elenco 2027 do Santa Cruz FC (`Matheus Albino` como `OFFICIAL`; demais 17 como `NEWS_RUMOR`, salários/contratos `NULL` = `"Não divulgado"`).
  - `V5` + `V6`: **755 atletas reais oficiais** de **20 clubes da Série B 2026** (44 páginas completas da **API-Football v3**, `data_confidence = OFFICIAL`, `total_minutes > 0`) + enriquecimento real de **7 dos 18 atletas do Santa Cruz** com suas estatísticas oficiais de 2026 (Matheus Albino, Ricardo Silva, Igor Inocêncio, Sávio, Kauan Lindes, Hélio Borges, Anselmo Ramon); demais 11 sem stats inventadas.
  - `V7` + `V8`: histórico real **2025** dos 7 atletas do Santa Cruz + **9 KPIs modernos reais da Série B 2026** (`avg_rating`, `duels_won_pct`, `tackles_per_90`, `interceptions_per_90`, `key_passes_per_90`, `pass_accuracy`, `dribbles_per_90`, `shots_on_target_per_90`, `saves_per_90`) em **761 atletas** + redistribuição automática de pesos no `FitScore` quando Orçamento/Contrato não forem públicos (zero notas falsas).
  - `V9`–`V18`: **~1.875 atletas reais oficiais** unificados no `2. Radar de Mercado`: **755 Série B 2026** + **371 Série A 2026** (trava folha ~R$ 2M filtra para 46 empréstimos viáveis) + **238 Série C** (8 atualizados em `V13` com jogos de 2026 + 184 novos na `V15`) + **245 Estaduais 2026** (`100` Paulistão A1 + `145` Carioca na `V15`) + **266 Mercado Sul-Americano** (Argentina B 2025, Uruguai 2025, Paraguai 2026 na `V17`, gerados pelo CLI 1-comando `python -m scout_etl.cli`) + **11 recém-contratados** (`V16`) + **371 atletas com histórico real de DM/Lesões** (`V18`, API-Football `/injuries`) + **24 atletas no elenco do Santa Cruz** (18 profissionais + 6 da Base Sub-20 na `V16`) + links de vídeo validados (`https://`) na Shortlist e Dossiê (`V18`).
- **Specs SDD Aprovadas (`docs/specs/`):**
  - `SPEC-001` a `SPEC-020` concluídas + auditoria OWASP Top 10 (2021) aprovada e corrigida (`8f37968`): RBAC `V20`, Rate Limit anti-spoof, BCrypt timing, logs de segurança, `application-prod.yml`, `Dockerfile`, CI (`.github/workflows/ci.yml`), 404, SEO/OG/sitemap/robots, LGPD + GA4 opt-in, CSP/HSTS em `vercel.json`, code-splitting e Playwright E2E.
- **Documentação Consolidada:** ver `docs/PROJECT_STATUS.md` para o inventário completo de dados, funcionalidades, testes e pendências pré-deploy.
- **Ambiente Local & Produção:**
  - **Local:** backend em H2 (PostgreSQL mode) com Flyway `V1`–`V36` (`http://localhost:8080`, `85` testes `mvn test`) e frontend Vite (`http://localhost:5173`, `0` erros build). `.env` e `.neon` são gitignored e nunca devem ser exibidos em chat.
  - **Produção Live:** Frontend no **Cloudflare Pages** (`https://mercado-coral.pages.dev/` com `_headers`/`_redirects` e `VITE_API_BASE_URL`), Backend no **Render Free** (`https://scoutcoral-api.onrender.com`, Docker Java 21, perfil `prod`, cache `MarketSnapshot` + GZIP) e Banco **Neon PostgreSQL** (`morning-field-29674294`). Keep-alive no `cron-job.org` a cada 10 min em `/api/v1/health` (sem `?db=true` para preservar o *scale-to-zero* do Neon).

## Regras de Deploy, Testes & UI (Aprendizados Consolidados)
- **Fluxo de Subida:** quando o usuário pedir para *analisar antes de subir*, mostrar o resumo objetivo do `git diff` e aguardar aprovação antes de `git commit`/`git push`. Ao subir, validar `mvn -q test` (se `backend-java/` mudou) e/ou `npm run build` (se `frontend/` mudou).
- **Isolamento de Testes (`H2` compartilhado):** testes `@SpringBootTest` + `MockMvc` que gravam no banco devem usar `@Transactional` (ou limpar os registros) para não falhar no CI Linux (`ubuntu-latest`) por diferença de ordem alfabética do Surefire.
- **Frontend Produção & Mobile:** `client.ts` deve sempre respeitar `VITE_API_BASE_URL` (nunca hardcodar `/api/v1` sem fallback de env); tooltips/popovers (`MetricLabel`) no mobile (`< sm`) devem usar posicionamento contido (`fixed inset-x-4`) para evitar overflow horizontal.

## Atribuição de Modelos & Execução em Runtime
- `AGENTS.md` e os arquivos `.agents/skills/*/SKILL.md` funcionam como **contratos declarativos de documentação e governança** da equipe, e **não** como um motor automático de troca de modelos em tempo de execução.
- O modelo de LLM efetivamente utilizado durante a execução é selecionado na **configuração de runtime da IDE, do orquestrador ou na invocação de subagentes**, adotando os modelos listados na tabela acima e em cada skill como a especificação oficial de equipe deste projeto.

### Política de Utilização do Orchestrator
- **Padrão obrigatório:** `Gemini Neon Medium` para coordenação e distribuição de tarefas no dia a dia.
- **Escalonamento excepcional (`Gemini Neon High`):** restrito exclusivamente a atividades que exijam maior capacidade de raciocínio, como planejamento de tarefas com múltiplas dependências, resolução de conflitos técnicos complexos, orquestração crítica envolvendo vários agentes ou decisões complexas de coordenação não resolvidas adequadamente no Medium. Nunca utilizar High por padrão em tarefas simples ou rotineiras.
- **Economia e qualidade:** priorizar modelos de menor custo quando suficientes, não acionar múltiplos agentes quando um único responsável resolve, evitar retransmitir históricos extensos e manter sempre a independência do QA (Plinio) e da segurança (Rildo).

## Fluxo Padrão de Evolução e Governança (Spec-Driven Development — SDD)
1. **Descoberta, QA & Produto (Plinio & Loraynne):** Plinio audita qualidade/dados (`P0`, `P1`, `P2`); Loraynne prioriza o backlog em linguagem simples e define objetivos claros.
2. **Especificação Única & Segurança Preventiva (Ênio & Rildo):** **Nenhuma implementação relevante começa sem SPEC aprovada em `docs/specs/`.** Ênio consolida requisitos funcionais, técnicos, de segurança (Rildo) e critérios de aceite (Plinio) em uma SPEC formal e a aprova antes da codificação.
3. **Implementação Especializada (Aldo & Frederico):** **Aldo** implementa Backend/Dados (`backend-java/`, `etl-python/`, SQL); **Frederico** implementa Frontend (`frontend/`) estritamente conforme a SPEC aprovada.
4. **Auditoria de Segurança & Revisão Técnica (Rildo & Ênio):** Rildo audita AppSec (bloqueando `CRÍTICO`/`ALTO`); Ênio revisa aderência à SPEC, arquitetura e testes.
5. **Validação QA & Homologação Final (Plinio, Loraynne & Ênio):** Plinio valida na aplicação; Loraynne confirma valor de negócio; Ênio emite o parecer final (com eficiência monitorada por **Douglas**).
