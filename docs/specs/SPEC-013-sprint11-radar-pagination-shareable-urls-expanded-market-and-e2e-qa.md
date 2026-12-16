# SPEC-013 — Sprint 11: Paginação Real, URLs Compartilháveis, Expansão da Base (`V15`) e Carimbo de Sincronização

**Status:** APROVADA (Ênio — Tech Lead)  
**Data:** 2026-12-16  
**Escopo:** Backend Java + Flyway `V15` (API-Football v3 paga) + Frontend React/TS

---

## 1. Objetivo de Negócio
Destravar o limite artificial de 20 jogadores no Radar, expandir o universo real de garimpagem (Série C completa + Estaduais/Copa do Nordeste 2026), exibir carimbo de data de sincronização e sincronizar filtros/comparativos com a URL para compartilhamento direto no X e WhatsApp.

---

## 2. Requisitos Técnicos — Backend & Dados (Aldo)

### 2.1. Paginação Real no Radar (`ScoutingController` + `ScoutingRecommendationService` + `ScoutingRecommendationResponse`)
- Adicionar `@RequestParam(defaultValue = "0") @Min(0) int page` em `GET /api/v1/scouting/recommendations` (mantendo `limit` como `size`, default `20`, `@Min(1) @Max(50)`).
- Adicionar 4 campos ao final de `ScoutingRecommendationResponse` (retrocompatível para JSON consumers):
  - `int totalMatched` — quantidade total de atletas que **realmente passaram** em todos os filtros (posição, idade, minutagem, nota mínima, realismo, busca).
  - `int page` — página atual (`0`-based).
  - `boolean hasMore` — `((page + 1) * effectiveLimit) < totalMatched`.
  - `String lastDataSyncDate` — data da última carga oficial (`"2026-12-16"`).
- Aplicar `.skip((long) effectivePage * effectiveLimit).limit(effectiveLimit)` após a ordenação da lista `matched`.

### 2.2. Expansão Real da Base via API-Football v3 (`V15__expand_serie_c_and_regional_2026.sql`)
- **NEVER** modificar `V1`–`V14`; criar exclusivamente `V15__expand_serie_c_and_regional_2026.sql` (compatível com PostgreSQL 16 e H2 PostgreSQL mode).
- Ler `API_FOOTBALL_KEY` exclusivamente do `.env` local (gitignored) — **NUNCA** logar, imprimir ou commitar a chave.
- Consultar na **API-Football v3**:
  1. **Brasileirão Série C (`league=75, season=2025`):** puxar os demais atletas reais com `>= 270` minutos jogados (pulando de 54 destaques para ~250–400 atletas reais da Série C, sem duplicar `external_id` e **sem sobrescrever** os 8 atletas atualizados para 2026 pela `V13`!).
  2. **Estaduais 2026 relevantes (ex.: Paulistão A1 `league=475, season=2026` e/ou Copa do Nordeste `season=2026` — descobrir ID real via `/leagues?country=Brazil&season=2026`):** puxar atletas reais com `>= 270` minutos jogados (`tier_level = 3`, `season_year = 2026`, `data_confidence = 'OFFICIAL'`, `data_source = 'API-Football v3'`, `salary_tier_estimate = NULL`, `contract_until = NULL`), evitando duplicar jogadores já presentes na Série A/B 2026 (`WHERE NOT EXISTS` por `external_id` em `players` e por `(player_id, club_id, season_id)` em `player_stints` / `player_season_summaries`).
- Adicionar `REGIONAL_2026` em `MarketScope` (para atletas `tier_level == 3 && season_year == 2026`) e incluir esses stints em `loadMarketStints(ALL)` e `intentCounts` (`regional2026`).
- **Zero dados inventados:** se algum KPI não existir na API, manter `NULL`.

### 2.3. Testes Backend
- Atualizar `ScoutingApiIntegrationTest` cobrindo:
  - Paginação (`page=0` vs `page=1` sem repetição de `playerId`, `totalMatched >= recommendations.size()`, `hasMore` coerente, `lastDataSyncDate` não vazio).
  - `marketScope=REGIONAL_2026` retornando `> 0` atletas reais de 2026 e `SERIE_C_STANDOUT` ampliado (`> 100` atletas).
  - `mvn test` 100% verde.

---

## 3. Requisitos Técnicos — Frontend (Frederico)

### 3.1. Paginação ("Carregar mais") & Carimbo de Sincronização (`ScoutingRadarPage.tsx` + `client.ts` + `scout.ts`)
- Atualizar `ScoutingRecommendationResponse` em `types/scout.ts` com `totalMatched`, `page`, `hasMore`, `lastDataSyncDate` e `intentCounts.regional2026?`.
- Atualizar `MarketScope` em `types/scout.ts` para incluir `"REGIONAL_2026"` e adicionar o botão de escopo **`Estaduais / Nordestão (2026)`** na barra de escopos do Radar.
- Exibir contador honesto: **`Mostrando X de Y atletas encontrados`** (usando `totalMatched`).
- Exibir carimbo discreto no cabeçalho do Radar: **`Base oficial sincronizada em 16/12/2026`** (formatado de `lastDataSyncDate`).
- Quando `hasMore === true`, renderizar botão **`Carregar mais (+20)`** ao final da lista que busca `page + 1` e **anexa** os novos cards sem perder o scroll (resetando `page = 0` sempre que qualquer filtro mudar!).

### 3.2. URLs Compartilháveis (URL State Sync — `App.tsx` + `ScoutingRadarPage.tsx`)
- Sincronizar com `window.location.search` via `window.history.replaceState`:
  - Aba ativa (`tab=squad|radar|shortlist|compare|h2h`), jogador em comparação (`compareId`, `comparePos`), e filtros do Radar (`scope`, `pos`, `profile`, `age`, `min`, `rating`, `sort`, `q`, `realistic`).
- Ao carregar a página com parâmetros na URL, restaurar exatamente a aba, filtros e comparação.
- Adicionar botão discreto **`Copiar link da busca`** no Radar (com toast `"Link copiado!"`).

### 3.3. Validação
- `npm run build` (`tsc -b && vite build`) com **0 erros**.
