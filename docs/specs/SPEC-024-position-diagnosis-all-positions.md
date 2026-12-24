# SPEC-024 — Diagnóstico por Posição (Todas as 7 Posições) + Contexto Competitivo + Polivalência Real

- **Status:** APROVADA (Ênio — Tech Lead & SDD | Loraynne — PM)
- **Base:** Evolução modular da `SPEC-023` (`ZAG` homologado) para `GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `PON` e `ATA`.

---

## 1. Modularização do Motor no Backend (`backend-java/`)
1. **Modularização em colaboradores coesos (substituindo `ZagDiagnosisCalculator` de 986 linhas):**
   - Quebrar o motor em classes pequenas e single-purpose:
     - `PositionDiagnosisProfile`: tabela imutável por posição (`GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `PON`, `ATA`) com `idealCount`, `minProCount`, `requiredStarters`, `minStarterPlusRotationPro` e os 4 KPIs (`MetricSpec`: `key`, `label`, `solidThreshold`, `regularThreshold`, `decimals`, `suffix`).
     - `PlayerDiagnosisEvaluator`: avalia cada atleta (hierarquia, amostra `>= 450'`, os 4 KPIs com `null -> null`, risco contratual/DM).
     - `SectorNarrativeBuilder`: gera os `DiagnosisIssue` multi-problema e resumos por dimensão.
     - `MarketRecommendationBuilder`: gera `SuggestedNeedPreset` e `radarParams` (`maxAge = 30`).
     - `PositionDiagnosisCalculator`: orquestrador enxuto unindo os colaboradores.
     - `idealCount`: `GOL:3, ZAG:4, LAT:4, VOL:4, MEI:3, PON:4, ATA:3`
     - `minProCount`: `GOL:2, ZAG:3, LAT:3, VOL:3, MEI:2, PON:3, ATA:3`
     - `requiredStarters`: `GOL:1, ZAG:2, LAT:2, VOL:1, MEI:1, PON:2, ATA:1`
     - `minStarterPlusRotationPro`: `3` para Eixo Central (`ZAG`, `VOL`, `ATA`), `2` para demais setores (`GOL`, `LAT`, `MEI`, `PON`)
     - **4 KPIs específicos por posição** (retornados prontos no DTO como `List<DiagnosisMetricDto>` — `key`, `label`, `value`, `decimals`, `suffix`, `tier` — eliminando campos fixos de `ZAG` e deixando o frontend 100% agnóstico e sem regras de negócio!):
       - `GOL`: `avgRating` (`6.90/6.50`), `savesPer90` (`3.2/2.2`), `passAccuracy` (`72/62`), `duelsWonPct` (`65/50`)
       - `ZAG`: `avgRating` (`6.80/6.50`), `duelsWonPct` (`60/50`), `defActionsPer90` (`2.0/1.5`), `passAccuracy` (`85/78`)
       - `LAT`: `avgRating` (`6.85/6.50`), `defActionsPer90` (`3.2/2.2`), `keyPassesPer90` (`1.1/0.6`), `duelsWonPct` (`55/48`)
       - `VOL`: `avgRating` (`6.90/6.55`), `duelsWonPct` (`58/50`), `defActionsPer90` (`3.5/2.4`), `passAccuracy` (`85/78`)
       - `MEI`: `avgRating` (`6.95/6.60`), `keyPassesPer90` (`1.8/1.0`), `passAccuracy` (`82/75`), `goalInvolvementsPer90` (`0.45/0.25`)
       - `PON`: `avgRating` (`6.90/6.55`), `dribblesPer90` (`2.0/1.1`), `keyPassesPer90` (`1.3/0.7`), `shotsOnTargetPer90` (`0.9/0.5`)
       - `ATA`: `avgRating` (`6.90/6.55`), `goalsPer90` (`0.40/0.22`), `shotsOnTargetPer90` (`1.0/0.6`), `duelsWonPct` (`48/40`)
2. **Remover guarda `position != ZAG` em `PositionDiagnosisService` e limpar código morto:**
   - Agora `GET /api/v1/clubs/{clubId}/positions/{position}/diagnosis` atende todas as 7 posições (`GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `PON`, `ATA`).
   - Remover `UnsupportedPositionDiagnosisException` e seu handler em `GlobalExceptionHandler` caso não haja mais nenhum uso no projeto.
3. **Contexto competitivo explícito (`competitionName`, `seasonYear`):**
   - Expor `competitionName` e `seasonYear` no `DiagnosedPlayer` (lidos direto de `PlayerStint.getSeason().getCompetition().getName()` e `PlayerStint.getSeason().getYear()` já carregados via `JOIN FETCH`, zero N+1).
4. **Regra de integridade mantida em 100%:**
   - `null` nunca vira `0`: guardar `hasOfficialStats == true` antes de ler `goalsPer90` / `assistsPer90` / `goalInvolvementsPer90` (evitando `0.00` em atletas sem stats oficiais pois `goals_per_90` e `assists_per_90` são `NOT NULL` no banco). Compostos `defActionsPer90` e `goalInvolvementsPer90` só somam quando `hasOfficialStats == true` e ambos os termos forem não-nulos.
   - Amostra mínima `>= 450'` em 2026 para validar qualidade e entrar nas médias do setor.
   - `maxAge` sugerido: `30` (quando média etária `>= 30` ou padrão).
   - `NEWS_RUMOR` informativo, nunca dispara `INSUFFICIENT_DATA` sozinho.

---

## 2. Polivalência Real do Elenco (`V22` Migration)
- Criar `V22__santa_cruz_versatility_secondary_positions.sql` em **SQL ANSI padrão** (sem `UPDATE ... FROM`), compatível com H2 e PostgreSQL 16, ancorado em `external_id` / nome do atleta vinculado ao clube foco (ex.: `Ricardo Graça` -> `secondary_position = 'LAT'`, mantendo zero stats inventadas).

---

## 3. Frontend (`PositionDiagnosisPanel.tsx` + `SquadPitchView.tsx`)
1. Generalizar `ZagDiagnosisPanel.tsx` -> `PositionDiagnosisPanel.tsx` (renderizando os 4 `metrics` retornados pelo backend + `competitionName` ao lado da minutagem 2026 + aviso âmbar de amostra curta `< 450'` com valores atenuados).
2. Em `SquadPitchView.tsx`: abrir `PositionDiagnosisPanel` em largura total (`lg:col-span-12`) para **qualquer** posição selecionada (`GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `PON`, `ATA`).
3. Em `ScoutingRadarPage.tsx`: limpar os retornos extras não usados de `readInitialRadarUrlFilters` (pendência menor apontada pelo Ênio na homologação da `SPEC-023`).
