# SPEC-005 — Aba Oportunidades: Série A 2026 (Empréstimos) & Série C 2025 (Destaques) (Sprint 6)

**Status:** APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)  
**Responsável SDD:** Ênio (Tech Lead) | **Produto:** Loraynne | **Padrão QA:** Plinio (Diretor de Futebol / CIGA)

---

## 1. Objetivo
Criar a aba **`3. Oportunidades`** no ScoutCoral para descobrir contratações de alto ROI nas divisões acima e abaixo do Santa Cruz FC usando **100% dados reais oficiais da API-Football v3**:
1. **Sem espaço na Série A (`SERIE_A_LOAN` · Temporada 2026):** atletas de clubes da Série A 2026 com baixa minutagem (`150 <= total_minutes <= 1700` e `minutes_pct <= 50%`), destacando jovens Sub-24 ou atletas com boa Nota Média / KPIs prontos para empréstimo.
2. **Destaques da Série C (`SERIE_C_STANDOUT` · Temporada 2025):** atletas com alta minutagem (`total_minutes >= 900` e `minutes_pct >= 55%`) e forte entrega na função na Série C 2025 *(explicitamente marcada como Temporada 2025 por honestidade de dados)*.

---

## 2. Escopo — Aldo (Flyway `V9` + Backend Java)
- **Imutabilidade:** NUNCA alterar `V1`–`V8`. Criar `backend-java/src/main/resources/db/migration/V9__api_football_opportunities_serie_a_2026_and_serie_c_2025.sql`.
- **Isolamento do Radar Principal (Série B 2026):**
  - As seasons `Série A 2026` (`tier_level = 1`, `season_year = 2026`) e `Série C 2025` (`tier_level = 3`, `season_year = 2025`) entram com `is_current = FALSE` para **NÃO poluir** o Radar principal da Série B (`V5`/`V6`), mantendo todos os testes existentes verdes!
  - Todos os registros da `V9` têm `data_confidence = 'OFFICIAL'`, `data_source = 'API-Football v3'`, `salary_tier_estimate = NULL`, `contract_until = NULL`, `preferred_foot = NULL`, e incluem os **9 KPIs modernos** (`avg_rating`, `duels_won_pct`, `tackles_per_90`, `interceptions_per_90`, `key_passes_per_90`, `pass_accuracy`, `dribbles_per_90`, `shots_on_target_per_90`, `saves_per_90`).
  - Excluir da `V9` duplicatas de jogadores que já estão no elenco 2027 do Santa Cruz (`V4`) ou já estão na Série B 2026 (`V5`/`V6`) usando `WHERE NOT EXISTS (...)`.
- **Novo Endpoint (`ScoutingController.java` + `OpportunityService.java`):**
  - `GET /api/v1/scouting/opportunities?clubId=1&tier=SERIE_A_LOAN|SERIE_C_STANDOUT&position=...&maxAge=...&onlyClubNeeds=false&limit=20`
  - Validações de segurança (`@Validated`, `@Positive clubId`, `@Min(16) @Max(45) maxAge`, `@Min(1) @Max(50) limit`, enum `OpportunityTier` retornando `400` RFC 7807 limpo se inválido).
  - Resposta `OpportunityResponse`:
    - `ClubSummaryDto targetClub`, `OpportunityTier tier`, `String tierLabel`, `String seasonLabel`, `int totalEvaluated`, `List<OpportunityPlayerDto> opportunities`.
  - `OpportunityPlayerDto`: `playerId`, `name`, `age`, `primaryPosition`, `secondaryPosition`, `currentClubName`, `currentClubShortName`, `competitionName`, `seasonYear`, `matchesPlayed`, `matchesStarted`, `totalMinutes`, `minutesPct`, `goals`, `assists`, `goalsPer90`, `assistsPer90`, `avgRating`, `shotsOnTargetPer90`, `keyPassesPer90`, `passAccuracy`, `tacklesPer90`, `interceptionsPer90`, `duelsWonPct`, `dribblesPer90`, `savesPer90`, `opportunityScore` (0–100), `opportunityTag`, `opportunityReason`, `fitsClubNeed` (`boolean`), `dataConfidence`, `dataSource`, `sourceNote`, `shortlistStatus`.
- **Compatibilidade com Comparativo & Shortlist:**
  - `PlayerComparisonService` (`GET /api/v1/players/{id}/compare`) e `ShortlistService` (`PUT /api/v1/scouting/shortlists`) devem localizar o `stint` e o `summary` de atletas da `V9` (mesmo com `season.isCurrent == false`) fazendo fallback para o último `stint`/`summary` do atleta quando não houver um `isCurrent == true`!
- **Validação:** `mvn test` 100% verde (novos testes cobrindo `SERIE_A_LOAN`, `SERIE_C_STANDOUT`, `tier=INVALID` 400 RFC 7807, e `compare` de um atleta de oportunidade).

---

## 3. Escopo — Frederico (Frontend — Nova Aba `3. Oportunidades`)
- **Zero alteração em `backend-java/` ou `etl-python/`.**
- **Navegação (`AppShell.tsx` + `App.tsx`):**
  - Atualizar passos numerados na sidebar e header mobile:
    - `1. Raio-X do Elenco`
    - `2. Radar de Mercado`
    - `3. Oportunidades` *(novo)*
    - `4. Shortlist`
  - Breadcrumb no Comparativo suportando voltar para `3. Oportunidades` quando o comparativo for aberto de lá.
- **Nova Página (`frontend/src/pages/OpportunitiesPage.tsx`):**
  - 2 sub-abas limpas (`role="tablist"`):
    - **`Sem espaço na Série A (2026)`** (`SERIE_A_LOAN`)
    - **`Destaques da Série C (2025)`** (`SERIE_C_STANDOUT`)
  - Faixa explicativa curta + `DataSourceLegend` (deixando explícito quando estiver vendo `Temporada 2025` na Série C).
  - Barra de filtros simples: **Posição**, **Idade Máxima**, toggle **"Só carências do Santa Cruz"** (`onlyClubNeeds`) e `"Limpar"`.
  - Cards limpos em 3 zonas com `Oficial`, badge da temporada (`Série A · 2026` ou `Série C · 2025`), `opportunityTag`, `opportunityReason`, `Nota Média` + 2 KPIs modernos da posição (reutilizando `modernKpis.ts`), `Score` e botões **`Comparar`** + **`Salvar`**.
- **Tipos & Client (`types/scout.ts`, `api/client.ts`):** adicionar `OpportunityTier`, `OpportunityPlayer`, `OpportunityResponse` e `scoutApi.getOpportunities(...)`.
- **Validação:** `npm run build` (`tsc -b && vite build`) com 0 erros, zero `dangerouslySetInnerHTML`, WCAG 2.2 preservado.
