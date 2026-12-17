# SPEC-016 — Sprint 14: ETL 1-Comando (`etl-python`) + Expansão Mercado Sul-Americano & Nordestão (`V17`)

**Status:** APROVADA (Ênio — Tech Lead)  
**Data:** 2026-12-17  
**Escopo:** `etl-python/` + `backend-java/` (`V17`) + `frontend/`

---

## 1. Objetivo de Negócio
1. Criar um **comando único de sincronização** no `etl-python` com *upsert* idempotente para PostgreSQL 16 (e exportação SQL enxuta para H2 dev), eliminando criação manual de scripts pontuais.
2. Expandir o garimpo acessível do Radar para **mercados sul-americanos compatíveis com folha ~R$ 2M/mês** (Série B Argentina / Primera Nacional, Uruguai e Paraguai) + verificação da Copa do Nordeste 2026, com 100% de dados reais da API-Football v3.

---

## 2. Requisitos Técnicos — ETL & Backend (Aldo)

### 2.1. Comando Único de Sincronização (`etl-python/`)
- Criar/evoluir CLI em `etl-python/src/scout_etl/cli.py` (executável via `python -m scout_etl.cli`) com subcomandos:
  - `sync-market`: sincroniza ligas configuradas da API-Football v3 (com `--league-id`, `--season`, `--min-minutes`, `--tier`, `--max-players`, `--export-sql <path>` ou upsert direto em PostgreSQL via `DATABASE_URL`).
  - `sync-transfers`: sincroniza transferências recentes (`/transfers?team={id}`, `>= 90` dias, ignorando `Return from loan` / `End of career`) com upsert idempotente ou `--export-sql`.
- Ler `API_FOOTBALL_KEY` apenas do `.env` / variável de ambiente — **nunca logar ou imprimir a chave**.
- Garantir `pytest` 100% verde em `etl-python/`.

### 2.2. Expansão Real Sul-Americana & Nordestão (`V17__south_american_market_expansion.sql`)
- Usar o novo CLI `etl-python` para consultar a **API-Football v3** (descobrindo IDs reais via `/leagues` para:
  - **Argentina Primera Nacional (2ª divisão)**,
  - **Uruguai Primera División**,
  - **Paraguai División Profesional**,
  - **Copa do Nordeste 2026** — incluir somente se houver atletas com `>= 180` min reais).
- Selecionar ~200–320 atletas reais bem distribuídos (`>= 270` min, `tier_level = 3`, `data_confidence = 'OFFICIAL'`, `data_source = 'API-Football v3'`, `salary_tier_estimate = NULL`, `contract_until = NULL`) e gerar `V17__south_american_market_expansion.sql` 100% idempotente (`WHERE NOT EXISTS`), compatível com H2 e PostgreSQL 16, mantendo o boot do H2 < 12s.
- **Zero dados inventados.**

### 2.3. Backend Java (`MarketScope.SOUTH_AMERICA`)
- Adicionar `SOUTH_AMERICA` em `MarketScope.java`.
- Em `ScoutingRecommendationService.java`:
  - `SOUTH_AMERICA` filtra stints cuja competição tem `country` diferente de `"Brazil"` (ex.: `Argentina`, `Uruguay`, `Paraguay`).
  - Incluir esses stints em `loadMarketStints(ALL)` (deduplicando por `playerId`) e em `intentCounts` (`"southAmerica"`).
  - Em `resolveOpportunityTag`: retornar tag legível do mercado (ex.: `"Argentina B 2026"`, `"Uruguai 2026"`, `"Paraguai 2026"`, ou `"{country} {seasonYear}"`).
  - Em `MarketRealismClassifier.java`: atletas de ligas sul-americanas (`tier_level >= 2` fora do Brasil) classificados como `REALISTIC` (compatíveis com garimpo de folha ~R\$ 2M/mês).
- Adicionar teste em `ScoutingApiIntegrationTest.java` validando `marketScope=SOUTH_AMERICA` (`> 0` atletas reais, `intentCounts.southAmerica > 0`) e rodar `mvn test` 100% verde.

---

## 3. Requisitos Técnicos — Frontend (Frederico)
- `frontend/src/types/scout.ts`: adicionar `"SOUTH_AMERICA"` em `MarketScope` e `southAmerica?: number` em `intentCounts`.
- `frontend/src/pages/ScoutingRadarPage.tsx`:
  - Adicionar botão de escopo **`Mercado Sul-Americano`** (`"SOUTH_AMERICA"`) em `MARKET_SCOPES` e pílula de atalho rápido `Mercado Sul-Americano` com contador ao vivo `intentCounts.southAmerica`.
  - Suportar `scope=SOUTH_AMERICA` na sincronização de URL.
- Validar `npm run build` com **0 erros**.
