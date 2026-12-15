# SPEC-004 — KPIs Modernos de Futebol & FitScore Sem Notas Falsas (Sprint 5)

**Status:** APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)  
**Responsável SDD:** Ênio (Tech Lead) | **Produto:** Loraynne | **Padrão QA:** Plinio (Diretor de Futebol / CIGA)

---

## 1. Objetivo
Elevar o ScoutCoral ao padrão de apresentação para a **Diretoria do Santa Cruz (Eduardo Freeland / CIGA)**:
1. **Eliminar notas "de enfeite":** Quando não existir dado real de **Orçamento** (`salaryTierEstimate == null`) ou **Situação Contratual** (`contractUntil == null` com status padrão sem fonte contratual), o `FitScoreCalculator` **não** gera nota fixa neutra (`5.0/10` ou `3.3/10`) — ele **redistribui o peso automaticamente** para os eixos com dados reais (`Minutagem`, `Produção Técnica`, `Idade`).
2. **Aproveitar os KPIs modernos que a API-Football v3 já entrega (custo R$ 0 extra):** `avg_rating`, `shots_on_target_per_90`, `key_passes_per_90`, `pass_accuracy`, `tackles_per_90`, `interceptions_per_90`, `duels_won_pct`, `dribbles_per_90`, `saves_per_90`.
3. **Evoluir o Dossiê Comparativo** com KPIs modernos por posição e **Veredito Executivo em 3 blocos** (*Por que contratar* · *Riscos / checar em vídeo* · *O que falta apurar*).

---

## 2. Escopo — Aldo (Flyway `V8` + ETL Python + Backend Java)
- **Imutabilidade:** NUNCA alterar `V1`–`V7`. Criar `backend-java/src/main/resources/db/migration/V8__modern_football_kpis_2026.sql`.
- **Novas colunas nullable em `player_season_summaries`:**
  - `avg_rating NUMERIC(4,2)`, `shots_on_target_per_90 NUMERIC(5,2)`, `key_passes_per_90 NUMERIC(5,2)`, `pass_accuracy NUMERIC(5,2)`, `tackles_per_90 NUMERIC(5,2)`, `interceptions_per_90 NUMERIC(5,2)`, `duels_won_pct NUMERIC(5,2)`, `dribbles_per_90 NUMERIC(5,2)`, `saves_per_90 NUMERIC(5,2)`.
- **Ingestão real (API-Football v3, Série B 2026 — 44 páginas):**
  - Ler `API_FOOTBALL_KEY` do `..\.env` (sem imprimir!).
  - Extrair dos payloads reais de 2026: `games.rating`, `shots.on`, `passes.key`, `passes.accuracy`, `tackles.total`, `tackles.interceptions`, `duels.won`/`duels.total`, `dribbles.success`, `goals.saves` — calcular taxas `/90` e `%` com proteção contra divisão por zero, gerar `UPDATE player_season_summaries SET ... WHERE ...` na `V8` para os **755 atletas de mercado** e os **7 atletas enriquecidos do Santa Cruz**.
  - Atualizar `etl-python/scout_etl/` (`models.py`, `api_football_ingestor.py`, `db_loader.py`) para persistir esses 9 KPIs em futuras cargas.
- **FitScore Honesto & KPIs por Posição (`FitScoreCalculator.java`, `ScoreBreakdownDto.java`):**
  - `hasBudgetData = (salaryTierEstimate != null)`
  - `hasContractData = (contractUntil != null || availabilityStatus == FREE_AGENT || availabilityStatus == LOAN || availabilityStatus == EXPIRING)`
  - Se `!hasBudgetData`, `budgetMaxWeight = 0.0` e `budgetFitScore = null`; se `!hasContractData`, `availabilityMaxWeight = 0.0` e `availabilityScore = null`. Os pesos ausentes são **redistribuídos proporcionalmente** entre `minutesMaxWeight`, `productionMaxWeight` e `ageMaxWeight` (somando sempre `100.0`!).
  - Atualizar `scoreProduction` usando os 9 KPIs modernos conforme a função (`GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `PON`, `ATA`) quando disponíveis, mantendo fallback limpo quando `null`.
  - Expor no `ScoreBreakdownDto`: `Double availabilityScore`, `Double budgetFitScore`, `List<String> strengths` (*Por que contratar*), `List<String> missingDataNotes` (*O que falta apurar*).
  - Expor os 9 KPIs nullable (`Double`) em `SquadPlayerDto` e `RecommendedPlayerDto`.
- **Validação:** `pytest -v` e `mvn test` 100% verdes.

---

## 3. Escopo — Frederico (Frontend — Dossiê de Diretoria & FitScore Honesto)
- **Zero alteração em `backend-java/` ou `etl-python/`.**
- **Tipos (`types/scout.ts`):** adicionar os 9 KPIs nullable em `SquadPlayer` e `RecommendedPlayer`; tornar `availabilityScore` e `budgetFitScore` `number | null` em `ScoreBreakdown` + adicionar `strengths?: string[]` e `missingDataNotes?: string[]`.
- **FitScore Honesto (`PlayerComparePage.tsx`):**
  - Só renderizar `ScoreBarRow` para eixos com `maxWeight > 0 && score !== null`.
  - Para eixos não avaliados (`Orçamento` ou `Contrato` sem dado público), exibir aviso limpo: `"Orçamento / Contrato não divulgados — peso redistribuído para desempenho em campo"`.
- **KPIs Modernos por Posição + Veredito Executivo (`PlayerComparePage.tsx` & `ScoutingRadarPage.tsx`):**
  - No **Comparativo / Dossiê PDF**: adicionar grade **"KPIs Modernos na Função (Série B 2026)"** destacando os 4–5 indicadores certos para a posição do alvo (`Nota Média`, `% Duelos`, `Desarmes/90`, `Interceptações/90`, `Passes-Chave/90`, `% Passe`, `Dribles/90`, `Chutes no Alvo/90`, `Defesas/90`) + bloco **"Veredito Executivo para a Diretoria"** em 3 colunas (*Por que contratar* · *Riscos / checar em vídeo* · *Falta apurar*).
  - No **Radar**: exibir `Nota` (`avgRating`) e os 2 principais KPIs modernos da posição em cada card de atleta.
- **Validação:** `npm run build` (`tsc -b && vite build`) com 0 erros, zero `dangerouslySetInnerHTML`, `@media print` limpo.
