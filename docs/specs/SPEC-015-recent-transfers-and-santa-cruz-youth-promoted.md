# SPEC-015 — Sprint 13: Filtro de Recém-Contratados (`/transfers` + Imprensa Dez/2026) & Base Sub-20 do Santa Cruz (`V16`)

**Status:** APROVADA (Ênio — Tech Lead)  
**Data:** 2026-12-16  
**Escopo:** Backend Java + Flyway `V16` + Frontend React/TS

---

## 1. Objetivo de Negócio
1. **Avaliar contratações recentes:** identificar atletas que acabaram de assinar com outro clube (últimos 90 dias, incluindo anúncios de dezembro/2026) para evitar sugerir alvos inviáveis no curto prazo — com badge transparente e toggle padrão **`Ocultar recém-contratados`**.
2. **Integrar os 6 garotos da Base Sub-20 do Santa Cruz promovidos ao profissional (BID Dez/2026):** incluí-los no elenco 2027 do Santa Cruz (Elenco Atual + Campinho & Profundidade) com badge **`Base Sub-20`** e sem inventar estatísticas profissionais.

---

## 2. Requisitos Técnicos — Backend & Dados (Aldo)

### 2.1. Migração `V16__recent_transfers_and_santa_cruz_youth_2027.sql`
- **NEVER** modificar `V1`–`V15`; criar exclusivamente `V16__recent_transfers_and_santa_cruz_youth_2027.sql` (compatível com H2 PostgreSQL mode e PostgreSQL 16).
- **Schema (`player_stints`):** adicionar 3 colunas opcionais (nullable):
  - `last_transfer_date DATE`
  - `last_transfer_club VARCHAR(120)`
  - `last_transfer_note VARCHAR(255)`
- **Schema (`players`):** adicionar `is_youth_promoted BOOLEAN NOT NULL DEFAULT FALSE`.
- **Feature 1 — Carga real de contratações recentes:**
  - Consultar via Python o endpoint oficial `/transfers?team={id}` da **API-Football v3** (usando `.env` local sem jamais logar/commitar a chave) para os clubes da Série B e Série A no banco, filtrando transferências com `date >= '2026-09-16'` e `type != 'Return from loan'` (apenas contratações/empréstimos novos reais, não meros retornos de empréstimo!).
  - Complementar com as contratações confirmadas de dezembro/2026 na imprensa para atletas presentes na nossa base (ex.: **Zé Ricardo**, **Guilherme Parede**, **Reginaldo**, **Nathan Camargo** → Chapecoense, se existirem em `players`), anotando em `last_transfer_note` a origem explícita (`API-Football v3 /transfers` ou `Imprensa Dez/2026`).
- **Feature 2 — 6 Atletas da Base Sub-20 do Santa Cruz (BID Dez/2026, Diário de Pernambuco / LeiaJá):**
  - Inserir (`WHERE NOT EXISTS` por `external_id`) os 6 atletas no elenco 2027 do Santa Cruz com `is_youth_promoted = TRUE`, `data_confidence = 'NEWS_RUMOR'`, `data_source = 'Diário de Pernambuco / LeiaJá (BID Dez/2026)'`, **ZERO estatísticas profissionais inventadas** (`player_season_summaries` não inventada / `NULL`):
    1. **Sansão** (`ATA`, `birth_date = '2007-01-01'` aproximado ou `NULL`? Usar `NULL` se data exata não publicada, colocando `"19 anos · 7G/4A em 23J no Sub-20 2026"` em `source_note` — zero datas inventadas!)
    2. **Luciano Bico** (`ZAG`, `source_note = 'Promovido da Base Sub-20 ao profissional (BID Dez/2026 · 20 anos)'`)
    3. **Vitor** (`LAT`, `source_note = 'Promovido da Base Sub-20 ao profissional — Lateral-direito (BID Dez/2026)'`)
    4. **Lucas Tocha** (`LAT`, `source_note = 'Promovido da Base Sub-20 ao profissional — Lateral-esquerdo (BID Dez/2026 · 20 anos)'`)
    5. **Jhonata Brow** (`VOL`, `source_note = 'Promovido da Base Sub-20 ao profissional (BID Dez/2026 · 19 anos)'`)
    6. **Guilherme Barthel** (`MEI`, `source_note = 'Promovido da Base Sub-20 ao profissional (BID Dez/2026 · 20 anos)'`)

### 2.2. Entidades, DTOs & Regras de Negócio
- `Player.java`: mapear `isYouthPromoted` (`boolean`).
- `PlayerStint.java`: mapear `lastTransferDate` (`LocalDate`), `lastTransferClub` (`String`), `lastTransferNote` (`String`).
- `SquadPlayerDto.java`: adicionar `boolean youthPromoted` ao final.
- `RecommendedPlayerDto.java`: adicionar ao final:
  - `boolean recentlyTransferred` (`lastTransferDate != null && !lastTransferDate.isBefore(today.minusDays(90))`)
  - `LocalDate lastTransferDate`
  - `String lastTransferClub`
  - `String lastTransferNote`
- `ScoutingController.java` & `ScoutingRecommendationService.java`:
  - Adicionar `@RequestParam(required = false) Boolean hideRecentlyTransferred` (default `true` ao navegar; quando busca por nome sem informar o parâmetro, mostra com badge transparente).
  - Quando `recentlyTransferred == true`, adicionar alerta explícito em `riskAlerts` do `ScoreBreakdownDto` (*"Recém-contratado por {clube} em {data} — baixa viabilidade de nova transferência no curto prazo"*).
- `SquadAnalysisService.java`: garantir que os 6 promovidos da base contem na profundidade do setor (24 atletas no elenco 2027), mantendo honestamente a régua de titularidade consolidada (como não têm minutagem profissional, não mascaram carência de titular pronto!).

### 2.3. Testes Backend
- Atualizar `ScoutingApiIntegrationTest` verificando:
  - Elenco do Santa Cruz contém os 6 atletas da Base Sub-20 (`youthPromoted == true`) totalizando `>= 24` jogadores.
  - Parâmetro `hideRecentlyTransferred=true` oculta atletas recém-contratados e `hideRecentlyTransferred=false` os exibe com `recentlyTransferred == true` e `lastTransferClub` preenchido.
  - `mvn test` 100% verde.

---

## 3. Requisitos Técnicos — Frontend (Frederico)

### 3.1. Tipos & API (`types/scout.ts` + `api/client.ts`)
- Adicionar `youthPromoted?: boolean` em `SquadPlayer`.
- Adicionar `recentlyTransferred?: boolean`, `lastTransferDate?: string | null`, `lastTransferClub?: string | null`, `lastTransferNote?: string | null` em `RecommendedPlayer`.
- Adicionar `hideRecentlyTransferred?: boolean` em `scoutApi.getRecommendations`.

### 3.2. UI — Recém-Contratados no Radar & Dossiê (`ScoutingRadarPage.tsx` + `PlayerComparePage.tsx` + `PlayerQuickViewDrawer.tsx`)
- No Radar, adicionar toggle claro ao lado de `Ocultando fora da folha (~R$ 2M)`:
  - **`Ocultando recém-contratados`** / **`Ocultar recém-contratados`** (ativo por padrão, sincronizado na URL como `hideRecent=0` quando desligado).
- Quando um atleta tiver `recentlyTransferred === true` (ex.: buscando por nome ou com o toggle desligado), exibir badge âmbar/laranja destacado: **`Recém-contratado · {clube} ({MM/yyyy})`** com tooltip exibindo `lastTransferNote`, tanto no card do Radar quanto no Quick View e Dossiê.

### 3.3. UI — Base Sub-20 no Raio-X & Campinho (`SquadAnalysisPage.tsx` + `SquadPitchView.tsx`)
- Na tabela **`Elenco Atual`** e no **`Campinho & Profundidade`**, exibir badge verde-esmeralda discreto **`Base Sub-20`** nos jogadores com `youthPromoted === true`.
- Na aba `Elenco Atual`, adicionar filtro rápido **`Todos (24)` | `Profissional` | `Base Sub-20 (6)`** para visualizar facilmente os garotos promovidos.

### 3.4. Validação
- `npm run build` (`tsc -b && vite build`) com **0 erros**.
