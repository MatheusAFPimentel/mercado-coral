# SPEC-017 — Sprint 15: Risco Médico Real (`/injuries`) + Link de Vídeo no Dossiê & Shortlist (`V18`)

**Status:** APROVADA (Ênio — Tech Lead + Rildo — AppSec)  
**Data:** 2026-12-17  
**Escopo:** `etl-python/` + `backend-java/` (`V18`) + `frontend/`

---

## 1. Objetivo de Negócio
Fechar o tripé do scouting profissional (**Dados + Condição Física/DM + Vídeo**) sem inventar nenhum dado:
1. Expor histórico real de lesões/afastamentos via endpoint `/injuries` da **API-Football v3** no Dossiê, Quick View e Radar (evitando contratações "bomba" com histórico recente de DM).
2. Permitir anexar um **link de vídeo (YouTube / Wyscout / Insta)** na Shortlist e visualizá-lo direto no Dossiê e no Caderno de Janela PDF, com validação estrita AppSec contra XSS (`https://` apenas).

---

## 2. Requisitos Técnicos — ETL & Backend (Aldo + Regra AppSec Rildo)

### 2.1. Subcomando `sync-injuries` no CLI (`etl-python/scout_etl/cli.py`)
- Adicionar subcomando `sync-injuries` consultando `GET /injuries?league={id}&season={year}` na **API-Football v3** (Série A `71` e Série B `72`, temporadas `2026` e `2025`), agregando por `player.id`:
  - `injury_count_recent`: quantidade de ocorrências distintas (datas distintas) de lesão/afastamento em 2025/2026 (excluindo suspensões por cartão, ex.: `Red Card`, `Yellow Cards`, `Suspended`!).
  - `last_injury_date`: data mais recente da lesão (`YYYY-MM-DD`).
  - `last_injury_reason`: motivo real retornado pela API (ex.: `Knee Injury`, `Muscle Injury`, `Hamstring`, truncado com segurança a 160 chars).
- Suportar `--export-sql` e `--database-url` (upsert idempotente) + testes em `etl-python/tests/test_cli.py`.

### 2.2. Migração `V18__medical_injuries_and_video_links.sql`
- **NEVER** editar `V1`–`V17`; criar exclusivamente `V18__medical_injuries_and_video_links.sql` (compatível com H2 PostgreSQL mode e PostgreSQL 16):
  - `ALTER TABLE players ADD COLUMN injury_count_recent INT NOT NULL DEFAULT 0;`
  - `ALTER TABLE players ADD COLUMN last_injury_date DATE;`
  - `ALTER TABLE players ADD COLUMN last_injury_reason VARCHAR(160);`
  - `ALTER TABLE scouting_shortlists ADD COLUMN video_url VARCHAR(500);`
- Popular `injury_count_recent`, `last_injury_date` e `last_injury_reason` exclusivamente para jogadores presentes na tabela `players` com registros reais no `/injuries` da API-Football (`UPDATE players SET ... WHERE external_id = 'apifb-player-...'`). **Zero dados inventados!**

### 2.3. Entidades, DTOs, Validação AppSec & Regras de Negócio
- `Player.java`: mapear `injuryCountRecent` (`int`), `lastInjuryDate` (`LocalDate`), `lastInjuryReason` (`String`).
- `ScoutingShortlist.java`: mapear `videoUrl` (`String`).
- **Validação AppSec obrigatória (Rildo — XSS / Open Redirect):**
  - Em `ShortlistUpsertRequest.java` e `ShortlistService.java`: se `videoUrl` não for nulo/vazio, exigir que comece estritamente com `https://` (`^https://[^\s<>"']{4,490}$`), rejeitando `javascript:`, `data:`, `http://`, espaços ou caracteres de controle com `400 Bad Request` (`BusinessRuleException`).
  - Nunca logar o conteúdo completo de `videoUrl` em logs de produção.
- DTOs:
  - `RecommendedPlayerDto.java` & `SquadPlayerDto.java`: adicionar ao final `int injuryCountRecent`, `LocalDate lastInjuryDate`, `String lastInjuryReason`.
  - `ShortlistItemDto.java` & `ShortlistUpsertRequest.java`: adicionar `String videoUrl`.
  - `PlayerComparisonResponse.java`: adicionar `String existingVideoUrl` (carregado da shortlist do usuário autenticado, `null` se não salvo).
- Alerta médico automático: em `ScoutingRecommendationService.java`, quando `injuryCountRecent >= 2`, adicionar alerta claro em `breakdown.riskAlerts` (*"Histórico recente de DM: {N} registros na API-Football (último: {motivo} em {data})"*).
- Testes (`ScoutingApiIntegrationTest.java`):
  - Testar que jogadores com lesões reais na `V18` retornam `injuryCountRecent > 0` e `lastInjuryReason` preenchido.
  - Testar salvamento de `videoUrl` válido (`https://youtube.com/watch?v=abc`) e **rejeição (`400`)** de `javascript:alert(1)` e `http://insecure.example`.
  - Rodar `pytest` + `mvn test` 100% verdes.

---

## 3. Requisitos Técnicos — Frontend (Frederico)
1. **Tipos & API (`types/scout.ts` + `api/client.ts`):**
   - Adicionar `injuryCountRecent?: number`, `lastInjuryDate?: string | null`, `lastInjuryReason?: string | null` em `RecommendedPlayer` e `SquadPlayer`.
   - Adicionar `videoUrl?: string | null` em `ShortlistItem` e `ShortlistUpsertPayload`, e `existingVideoUrl?: string | null` em `PlayerComparisonResponse`.
2. **Risco Médico Real (Radar, Quick View & Dossiê):**
   - Criar `MedicalRiskBadge` em `UiPrimitives.tsx`: quando `injuryCountRecent >= 2`, exibir badge discreto rose/âmbar **`DM: {N} registros`** (tooltip com motivo + data) no card do Radar e no Quick View Drawer.
   - No **Dossiê (`PlayerComparePage.tsx`)**, exibir bloco compacto **`Histórico Médico (DM — API-Football)`**:
     - Se `injuryCountRecent > 0`: mostra contagem, última lesão (`lastInjuryReason`) e data (`dd/MM/yyyy`).
     - Se `0`: mostra explicitamente **`Sem lesões registradas na API-Football`** (honesto, nunca inventa "100% saudável").
3. **Link de Vídeo na Shortlist, Dossiê e Caderno de Janela (`ShortlistPage.tsx`, `PlayerComparePage.tsx`):**
   - Em `ShortlistPage.tsx` (edição inline do card da Shortlist): adicionar campo **`Link de vídeo (YouTube / Wyscout)`** (placeholder `https://youtube.com/...`, validação client-side `https://`).
   - Quando `videoUrl` válido (`https://`) existir, exibir botão **`Assistir vídeo ↗`** (`target="_blank" rel="noopener noreferrer"`) no card da Shortlist, no cabeçalho do Dossiê (`existingVideoUrl`) e no **Caderno de Janela PDF**!
4. **Validação:** `npm run build` (`tsc -b && vite build`) com **0 erros**.
