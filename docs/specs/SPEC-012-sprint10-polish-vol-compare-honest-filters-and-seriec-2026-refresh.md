# SPEC-012 — Sprint 10: Polimento Cirúrgico, Remoção de Filtros Sem Dado, Consistência VOL & Refresh 2026 da Série C

**Status:** APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)  
**Responsáveis:** Plinio (QA) + Loraynne (PM) + Ênio (Tech Lead)

---

## 1. Objetivo
1. Corrigir os 4 achados menores de polimento do Plinio (terminologia `Meta`, concordância `"Falta 1 peça"`, consistência `VOL` no Comparativo, label `"Gols + Assist."` sem truncamento e limpeza de espaços duplos).
2. **Remover completamente** o toggle `"Só Livres / Pré-Contrato (≤ 6m)"` e o filtro `"Situação Contratual"` do Radar (não temos dados públicos de contrato — zero controles mortos).
3. Trocar o nome determinístico `"Só alvos realistas"` por **`Filtrar estrelas da Série A`** (e selos `Negociação complexa` / `Perfil elite Série A`).
4. **Atualizar os Destaques da Série C com números reais de 2026 (`V13`)**: consultar na API-Football v3 onde os destaques da Série C 2025 jogaram em 2026 (Estaduais 2026, Copa do Brasil 2026, Copa do Nordeste 2026, etc.) e trazer estatísticas reais de 2026 mantendo o histórico de 2025 em `prev_season_*`!

---

## 2. Escopo — Aldo (Flyway `V13` + Backend Java)
- **Imutabilidade:** NUNCA alterar `V1`–`V12` nem expor `API_FOOTBALL_KEY`.
- **`V13__cleanup_spaces_and_seriec_2026_refresh.sql`:**
  - Normalizar espaços duplos em `players.name` (`REPLACE(REPLACE(TRIM(name), '  ', ' '), '  ', ' ')`).
  - Consultar na API-Football v3 (`season=2026`, chave em `..\.env`, até ~45 chamadas) os atletas da **Série C 2025** presentes na `V9`. Para cada atleta com jogos profissionais reais em **2026** (`total_minutes >= 180`, ignorando U20), atualizar na `V13` o `player_season_summaries` preservando os números de 2025 em `prev_season_year=2025, prev_season_matches, prev_season_minutes`, gravando os números reais de 2026 (e os 9 KPIs modernos quando presentes) e `source_note = 'Atualizado com 2026 (<Liga> — API-Football v3) + histórico Série C 2025'`. Os sem jogos em 2026 permanecem intactos em 2025.
- **Consistência `VOL` vs. `MEI` no Comparativo (`PlayerController`, `PlayerComparisonService`):**
  - Aceitar `@RequestParam(required = false) Position position` em `GET /api/v1/players/{playerId}/compare` e `GET /api/v1/players/compare-head-to-head`.
  - Quando `position` for informado, avaliar o candidato nessa posição (usando incumbentes do Santa Cruz daquela posição, ex.: `Fernandinho` para `VOL`, além de percentis e arquétipo coerentes!).
- **Linguagem executiva em `MarketRealismClassifier`:** substituir `"fora da realidade"` por `"Perfil elite Série A — titular frequente na 1ª divisão"`.
- **Testes:** validar `compare?position=VOL` retornando incumbente `VOL` (`Fernandinho`) e zero nomes com espaço duplo; `mvn test` 100% verde.

---

## 3. Escopo — Frederico (Frontend)
- **Zero alteração em `backend-java/` ou `etl-python/`.**
- **Polimento (`SquadAnalysisPage.tsx`, `SquadPitchView.tsx`, `utils/modernKpis.ts`):**
  - `Nova Carência` / `Editar carência` / `Excluir carência` → **`Nova Meta`** / **`Editar meta`** / **`Excluir meta`**.
  - `"Faltam 1 peça"` → **`"Falta 1 peça"`** (singular/plural correto).
  - `"Participações em Gol"` → **`"Gols + Assist."`** (sem truncar a 1280px).
- **Limpeza de filtros & novo nome (`ScoutingRadarPage.tsx`, `UiPrimitives.tsx`, `types/scout.ts`):**
  - **Remover** o toggle `"Só Livres / Pré-Contrato (≤ 6m)"` e o select `"Situação Contratual"` dos filtros avançados do Radar.
  - Renomear o rótulo UI do perfil `VALUE_MARKET` para **`Custo-Benefício`** (sem mencionar pré-contrato).
  - Renomear o toggle `Só alvos realistas para o Santa` para **`Filtrar estrelas da Série A`** (com tooltip explicativo claro) e atualizar `MarketRealismBadge` para **`Negociação complexa`** (`STRETCH`) e **`Perfil elite Série A`** (`UNREALISTIC`).
- **Propagar `position` ao Comparativo (`App.tsx`, `ScoutingRadarPage.tsx`, `PlayerComparePage.tsx`, `HeadToHeadComparePage.tsx`, `api/client.ts`):**
  - Passar `position` selecionada no Radar para `comparePlayer` e `compareHeadToHead` para que atletas filtrados como `VOL` comparem contra `Fernandinho` com o mesmo FitScore do Radar!
- **Validação:** `npm run build` (`tsc -b && vite build`) com **0 erros**.
