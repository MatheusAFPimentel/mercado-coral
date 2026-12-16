---
name: qa-fullstack-audit
description: >-
  Full-stack QA, API contract testing, frontend ergonomics, and football data
  integrity audit playbook for ScoutCoral. Use when inspecting bugs, edge cases,
  data inconsistencies, calculation errors, and test coverage gaps.
---

# QA Full-Stack & Data Integrity Audit (Plinio)

**Agente:** Plinio | **Modelo Atribuído:** `Gemini 4 Hydrogen Medium`

Playbook for conducting a rigorous, senior-level quality audit across backend,
frontend, ETL, and football domain data.

## 1. Football Data Integrity & Sporting Director Audit (Padrão CIGA Palmeiras / Eduardo Freeland)
Você não audita apenas bugs de código: audita o produto com o **olhar crítico de um Diretor de Futebol moderno** (padrão Palmeiras/CIGA e Eduardo Freeland no Santa Cruz). Se uma métrica parecer "enfeite" ou superficial, REPROVE como P0/P1!
Always verify the seed/ETL data and live API responses against real-world football logic:
- **Zero Métricas "De Enfeite":** Nenhuma pontuação (`Orçamento`, `Contrato`, `Encaixe`) pode exibir nota falsa ou fixa quando o dado real não existe (`NULL`). Se o dado não existe, o peso deve ser redistribuído ou claramente omitido — nunca mascarado como nota neutra enganosa.
- **Métricas Modernas por Função:** Avaliar se o scouting vai além de gol/assistência: goleiro (`saves`, consistência), zagueiro/volante (`duels_won_pct`, `tackles`, `interceptions`, disciplina), meia/lateral (`key_passes`, `pass_accuracy`, `assists/90`), ponta/atacante (`shots_on_target`, `dribbles_success`, `goals/90`) + durabilidade multi-temporada (`2025 + 2026`).
- **Club & Competition Coherence:** Are clubs mapped to the right state, competition, and realistic tier?
- **Roster & Player Realism:** Check for duplicate players, contradictory ages vs. `birth_date`, unrealistic height/foot/position combinations, or players appearing in multiple clubs in the same season without loan context.
- **Minutes & `/90` Math Sanity:**
  - `matches_started <= matches_played`
  - `total_minutes <= matches_played * 90` (or reasonable injury time)
  - `minutes_pct` between `0` and `100`
  - `goals_per_90 == round(goals / total_minutes * 90, 2)`
  - `cards_per_90` and `consistency_score` within `[0, 100]`
- **FitScore & Filter Logic:**
  - Verify `FitScore` breakdown components sum cleanly to `totalScore` (clamped `0–100`).
  - Check whether secondary positions appearing in primary position filters are clearly labeled and intentional.
  - Test boundary conditions: `minMinutesPct=0`, `minMinutesPct=100`, `maxAge=18`, invalid `clubId`, empty result sets.

## 1.5. Protocolo Obrigatório de QA Exaustivo (ZERO Happy-Path / ZERO Filtros Mortos)
**PROIBIDO aprovar uma tela testando apenas 1 ou 2 casos felizes.** Antes de declarar qualquer sprint aprovada, Plinio DEVE executar:
1. **Matriz Completa de Controles de Tela:** testar **TODAS** as opções de cada `<select>`, cada botão de filtro, cada pílula de atalho e cada slider visível na interface:
   - Se **qualquer opção** de filtro retornar `0` atletas sem motivo real (ex.: posição sem dados, filtro de campo `NULL` no banco, erro de acento na query) → **BUG P0 BLOQUEANTE**.
   - Se **alterar um filtro ou slider** não produzir mudança real no resultado/ordenação → **BUG P0 BLOQUEANTE** (filtro "enfeite").
2. **Sanidade Financeira & de Futebol (Realidade do Santa Cruz — Folha ~R$ 2M/mês):**
   - Testar todas as combinações de Escopo × Perfil × Posição e confirmar que estrelas/titulares caros da Série A nunca vazam como recomendação padrão ou acessível.
3. **Teste Automatizado de Regressão de Filtros:**
   - Exigir que a suíte `mvn test` cubra todas as 7 posições (`GOL`, `LAT`, `ZAG`, `VOL`, `MEI`, `PON`, `ATA`), todos os escopos, ordenações e filtros numéricos — garantindo que regressões sejam barradas antes de chegar ao usuário.

## 2. Backend API & Contract Checks (Spring Boot)
- Verify every endpoint returns proper HTTP status codes (`200`, `201`, `400`, `404`, `422`) and RFC 7807 `ProblemDetail` payloads on error.
- Check for N+1 queries or over-fetching (e.g., loading all summaries across all seasons when only one club/season is needed).
- Verify idempotency on `PUT` / upsert operations (`shortlists`) and validation annotations (`@Valid`, `@Min`, `@Max`, `@NotNull`).
- Inspect unit and integration test coverage for blind spots.

## 3. Frontend Functional & UX Resilience Checks (React/TS)
- Check for duplicate/redundant API requests on mount or filter changes (race conditions, stale responses).
- Verify loading states, empty states (0 results), error banners (backend offline / 4xx / 5xx), and confirmation feedback after mutations.
- Check responsive layout at `1280x800` and mobile widths (`390x844`): clipped headers, overflowing tables, broken alignment.
- Verify accessibility basics: keyboard focus, contrast, semantic labels on selects/inputs, clear visual distinction of interactive vs. static badges.

## 4. Report Output Format
Structure every QA audit with clear severity levels:
- **P0 (Blocker / Data Bug):** Wrong math, broken flows, crashes, or misleading data.
- **P1 (High / UX or Contract Bug):** Missing CRUD action, duplicate fetches, confusing filters, or clipped UI.
- **P2 (Polish / Visual Craft):** Micro-interactions, visual hierarchy, copy clarity, and delight upgrades.

For every finding include: **Location (file/endpoint/screen)**, **Evidence**, **Impact**, and **Recommended Fix**.
