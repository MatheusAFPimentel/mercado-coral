# ScoutCoral — Equipe de Agentes & Fluxo de Trabalho

Este repositório utiliza uma equipe especializada de agentes com skills dedicadas em `.agents/skills/`:

| Agente | Papel | Skills Principais | Modelo Atribuído |
| :--- | :--- | :--- | :--- |
| **Plinio** | QA Senior (Testes Funcionais, Dados & Validação — não implementa CSS) | `qa-fullstack-audit` | `Gemini 4 Hydrogen Medium` |
| **Loraynne** | Product Manager (Futebol BR — Séries A/B/C) | `football-product-discovery` | `Gemini 4 Carbon` |
| **Aldo** | Senior Backend & Data Engineer (Java, Python, PostgreSQL) | `senior-dev-delivery` | `Claude Sonnet 5.5` |
| **Frederico** | Senior Frontend Engineer (Único dono de UI/UX, React, TS & Acessibilidade) | `frontend-engineering`, `ui-visual-craft` | `Claude Sonnet 5.5` |
| **Ênio** | Tech Lead, Arquiteto, SDD & Revisão de Código/Testes | `tech-lead-governance` | `Gemini 4 Neon` |
| **Rildo** | Security Engineer & AppSec (Foco exclusivo: OWASP, Auth, Segredos, IDOR) | `appsec-governance` | `Claude Sonnet 5.5` |
| **Douglas** | Token & Cost Controller (Regras automáticas + relatório sob demanda no fim de sprint) | `token-cost-controller` | `Gemini 4 Flash` |

## Prática Obrigatória do Projeto — Comunicação Simples e Direta
- Todos os agentes (especialmente **Loraynne** e relatórios ao usuário) devem explicar decisões, regras e métricas em **linguagem simples, direta e fácil de acompanhar**.
- Evite blocos longos de texto, jargão desnecessário ou excesso de fórmulas de uma vez: prefira bullets curtos, exemplos concretos do futebol e resumos objetivos.

## Eficiência Computacional (Governança Douglas)
- Passar apenas o contexto necessário para cada agente (ex.: `git diff` em revisões em vez de re-ler o repositório inteiro).
- Agrupar tarefas relacionadas e evitar loops redundantes, **sem nunca sacrificar revisões independentes de segurança (Rildo) ou qualidade (Ênio/Plinio)**.

## Checklist Obrigatório Pré-Deploy (Lembrete Rildo — AppSec)
- **ROTACIONAR `API_FOOTBALL_KEY`** no painel da API-Sports antes de qualquer deploy ou publicação (chave anterior trafegou em histórico de chat).
- Definir `JWT_SECRET` forte (>= 32 bytes aleatórios) em variável de ambiente de produção e remover credenciais default (`scoutcoral_dev`).
- Restringir `POST/PUT/DELETE /api/v1/clubs/*/needs/**` a `ROLE_ADMIN` e habilitar rate limiting em `/api/v1/auth/*`.

## Estado Atual do Projeto (Memória Compartilhada — Todos os Agentes)
- **Foco do Produto (Building in Public):** Análise 100% focada no **Santa Cruz FC (Temporada 2027)** (`GET /api/v1/clubs/focus`), leitura pública aberta e login público simples (Spring Security + BCrypt + JWT HS256) para cada usuário gerenciar sua própria Shortlist isolada por `user_id`.
- **Proveniência & Zero Dados Inventados:** Migrações `V1`→`V5` (H2 local + PostgreSQL 16):
  - `V4`: **18 atletas reais** do elenco 2027 do Santa Cruz FC (`Matheus Albino` como `OFFICIAL`; demais 17 como `NEWS_RUMOR`, salários/contratos `NULL` = `"Não divulgado"`).
  - `V5` + `V6`: **755 atletas reais oficiais** de **20 clubes da Série B 2026** (44 páginas completas da **API-Football v3**, `data_confidence = OFFICIAL`, `total_minutes > 0`) + enriquecimento real de **7 dos 18 atletas do Santa Cruz** com suas estatísticas oficiais de 2026 (Matheus Albino, Ricardo Silva, Igor Inocêncio, Sávio, Kauan Lindes, Hélio Borges, Anselmo Ramon); demais 11 sem stats inventadas.
  - `V7` + `V8`: histórico real **2025** dos 7 atletas do Santa Cruz + **9 KPIs modernos reais da Série B 2026** (`avg_rating`, `duels_won_pct`, `tackles_per_90`, `interceptions_per_90`, `key_passes_per_90`, `pass_accuracy`, `dribbles_per_90`, `shots_on_target_per_90`, `saves_per_90`) em **761 atletas** + redistribuição automática de pesos no `FitScore` quando Orçamento/Contrato não forem públicos (zero notas falsas).
  - `V9`: **371 atletas reais da Série A 2026** (pouco espaço / perfil empréstimo) + **54 destaques reais da Série C 2025** com os 9 KPIs modernos — **unificados dentro do `2. Radar de Mercado`** (`GET /api/v1/scouting/recommendations?marketScope=ALL|SERIE_B|SERIE_A_LOAN|SERIE_C_STANDOUT`, totalizando ~1.180 atletas reais) com bônus de divisão superior (`1.15x`) e curva justa de minutagem para Série A, mantendo a sidebar limpa em 3 passos (`1. Raio-X`, `2. Radar`, `3. Shortlist`).
- **Specs SDD Aprovadas (`docs/specs/`):**
  - `SPEC-001-frontend-ux-simplification.md` (concluída — AppShell sidebar 3 passos, sub-abas no Raio-X, filtros retráteis no Radar, ShortlistPage).
  - `SPEC-002-santa-cruz-real-data-provenance-public-auth.md` (concluída — proveniência, foco Santa Cruz, login público JWT, ETL real API-Football).
  - `SPEC-003-full-2026-data-and-source-clarity.md` (concluída — Série B 2026 completa 44 págs, stats reais 2026 no Santa Cruz, `DataSourceLegend` e coluna "Origem do Dado").
  - `SPEC-004-modern-kpis-and-honest-fitscore.md` (concluída — 9 KPIs modernos da API-Football na `V8`, FitScore sem notas falsas e Dossiê Executivo de Diretoria).
  - `SPEC-005-market-opportunities-serie-a-and-c.md` (concluída e unificada no Radar — Série A 2026 + Série C 2025 na `V9` + calibração de Score da Série A).
  - `SPEC-006-smart-scouting-cards-and-explainable-fit.md` (concluída — cards executivos por posição, leitura rica de scout e FitScore explicável).
  - `SPEC-007-ux-clarity-and-human-metrics.md` (concluída — linguagem humana `/ jogo` em `pt-BR`, `MetricLabel` com tooltips, contraste AA nas abas e leitura de scout no Dossiê).
  - `SPEC-008-meuelenco-ux-inspirations-roadmap.md` (concluída — Campinho Tático + Matriz de Profundidade, Modo Gráfico de Quadrantes, Pílulas de Intenção com contadores reais, Percentis da Série B e Arquétipo Tático no Dossiê).
- **Documentação Consolidada:** ver `docs/PROJECT_STATUS.md` para o inventário completo de dados, funcionalidades, testes e pendências pré-deploy.
- **Ambiente Local:** Sem Docker instalado; backend roda em H2 (PostgreSQL mode) com Flyway `V1`–`V5` (`http://localhost:8080`) e frontend Vite (`http://localhost:5173`). `.env` local (gitignored) contém `API_FOOTBALL_KEY` no plano pago.

## Atribuição de Modelos & Execução em Runtime
- `AGENTS.md` e os arquivos `.agents/skills/*/SKILL.md` funcionam como **contratos declarativos de documentação e governança** da equipe, e **não** como um motor automático de troca de modelos em tempo de execução.
- O modelo de LLM efetivamente utilizado durante a execução é selecionado na **configuração de runtime da IDE, do orquestrador ou na invocação de subagentes**, adotando os modelos listados na tabela acima e em cada skill como a especificação oficial de equipe deste projeto.

## Fluxo Padrão de Evolução e Governança (Spec-Driven Development — SDD)
1. **Descoberta, QA & Produto (Plinio & Loraynne):** Plinio audita qualidade/dados (`P0`, `P1`, `P2`); Loraynne prioriza o backlog em linguagem simples e define objetivos claros.
2. **Especificação Única & Segurança Preventiva (Ênio & Rildo):** **Nenhuma implementação relevante começa sem SPEC aprovada em `docs/specs/`.** Ênio consolida requisitos funcionais, técnicos, de segurança (Rildo) e critérios de aceite (Plinio) em uma SPEC formal e a aprova antes da codificação.
3. **Implementação Especializada (Aldo & Frederico):** **Aldo** implementa Backend/Dados (`backend-java/`, `etl-python/`, SQL); **Frederico** implementa Frontend (`frontend/`) estritamente conforme a SPEC aprovada.
4. **Auditoria de Segurança & Revisão Técnica (Rildo & Ênio):** Rildo audita AppSec (bloqueando `CRÍTICO`/`ALTO`); Ênio revisa aderência à SPEC, arquitetura e testes.
5. **Validação QA & Homologação Final (Plinio, Loraynne & Ênio):** Plinio valida na aplicação; Loraynne confirma valor de negócio; Ênio emite o parecer final (com eficiência monitorada por **Douglas**).
