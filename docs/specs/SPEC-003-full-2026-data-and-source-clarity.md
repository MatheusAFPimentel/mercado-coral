# SPEC-003 — Base Real Completa 2026 & Clareza do Campo "Fonte" (Sprint 4)

**Status:** APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)  
**Responsável SDD:** Ênio (Tech Lead) | **Produto:** Loraynne | **Eficiência:** Douglas

---

## 1. Objetivo
1. Expandir a base real oficial do Radar de 234 atletas para **toda a Série B 2026 (44 páginas na API-Football v3)** e enriquecer o elenco 2027 do **Santa Cruz FC (18 atletas)** com suas **estatísticas reais de 2026** quando encontradas de forma inequívoca na API-Football (sem inventar nenhum dado!).
2. Eliminar a confusão relatada pelo usuário sobre a coluna **"Fonte"** na interface, deixando 100% claro o que é *origem do vínculo no elenco* vs. *origem dos números 2026*, com legenda simples e data da última coleta.

---

## 2. Escopo — Aldo (ETL Python + Flyway `V6`)
- **Imutabilidade:** NUNCA alterar `V1`–`V5`. Toda carga nova entra em `backend-java/src/main/resources/db/migration/V6__api_football_2026_full_serie_b_and_santa_cruz_stats.sql`.
- **Série B 2026 Completa (`league=72`, `season=2026`, todas as 44 páginas):**
  - Ingerir todos os atletas reais com `total_minutes > 0` (deduplicados, excluindo duplicata do Santa Cruz 2026, todos com `data_confidence = 'OFFICIAL'`, `data_source = 'API-Football v3'`, `salary_tier_estimate = NULL`, `contract_until = NULL`, `preferred_foot = NULL`).
  - Usar `INSERT ... SELECT ... WHERE NOT EXISTS (...)` compatível com H2 e PostgreSQL 16 (para complementar `V5` sem conflito de chave única).
- **Enriquecimento Honesto do Elenco 2027 do Santa Cruz (`V4`):**
  - Para os 18 atletas do Santa Cruz na `V4`, buscar na base já puxada da Série B 2026 (e, se necessário, buscas pontuais `/players?search=...&season=2026` na API-Football em ligas brasileiras `71/72/75` sem gastar mais de ~20 chamadas extras) suas **estatísticas reais de 2026** (`matches_played`, `matches_started`, `total_minutes`, `minutes_pct`, `goals`, `assists`, `goals_per_90`, `assists_per_90`, `cards_per_90`, `consistency_score`, além de `birth_date`/`height_cm` oficiais se encontrados).
  - Gravar em `player_season_summaries` vinculando ao `player_id` real da `V4` (`club_id` = Santa Cruz, `season_id` = season 2027/2026 current) com `data_confidence = 'OFFICIAL'`, `data_source = 'API-Football v3'`, `source_note = 'Desempenho real na temporada 2026 (clube anterior — API-Football v3)'`.
  - **Regra de ouro:** Se algum dos 18 atletas não tiver correspondência inequívoca na API-Football 2026 (ex.: jogava fora do Brasil ou sem dados na API), **NÃO inventar nada** — manter sem linha em `player_season_summaries` (`Aguardando API-Football`).
- **Validação:** `pytest -v` e `mvn test` 100% verdes (zero exposição da `API_FOOTBALL_KEY`).

---

## 3. Escopo — Frederico (Frontend — Clareza Total da Origem dos Dados)
- **Zero alteração em `backend-java/` ou `etl-python/`.**
- **Legenda Clara de Origem dos Dados (Raio-X e Radar):**
  - Criar componente reutilizável `DataSourceLegend` compacto (1 faixa limpa, `no-print`) explicando em linguagem simples:
    - **Oficial (API-Football):** números reais da temporada 2026
    - **Notícia / Imprensa:** vínculo do jogador apurado em jornais esportivos (ainda sem registro oficial na API)
    - **Não divulgado:** dado privado (salário/contrato não público)
- **Coluna "Origem" autoexplicativa (`SquadAnalysisPage.tsx`):**
  - Trocar o cabeçalho seco `"Fonte"` por **"Vínculo / Dados"** (ou **"Origem do Dado"**) exibindo de forma intuitiva:
    - Badge do vínculo (`Anunciado` para `OFFICIAL` ou `Imprensa` para `NEWS_RUMOR`) + indicação clara abaixo se os números 2026 são oficiais (`Stats 2026: API-Football`) ou pendentes (`Sem stats 2026`).
- **Selo de atualização (`AppShell.tsx`):**
  - Exibir no rodapé da sidebar: `"Base: API-Football · Temporada 2026 (Série B)"`.
- **Validação:** `npm run build` (`tsc -b && vite build`) com 0 erros, zero `dangerouslySetInnerHTML`, WCAG 2.2 mantido.

---

## 4. Critérios de Aceite (Plinio)
1. Radar de Mercado exibe a base expandida da Série B 2026 (> 500 atletas reais oficiais avaliados).
2. Elenco do Santa Cruz exibe estatísticas reais de 2026 nos atletas encontrados na API-Football (e mantém `"Sem stats 2026"` / `"Aguardando API-Football"` nos não encontrados, sem inventar).
3. Legenda de origem dos dados e coluna **"Origem do Dado"** explicam de forma imediata e sem dúvida o significado de cada selo.
4. `pytest`, `mvn test`, `npm run build` e validação ao vivo em `http://localhost:5173` com `0` erros.
