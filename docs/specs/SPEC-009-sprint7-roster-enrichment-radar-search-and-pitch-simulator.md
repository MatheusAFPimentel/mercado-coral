# SPEC-009 — Sprint 7: Enriquecimento Real dos 11 Atletas do Santa Cruz, Busca no Radar & Campinho Simulador

**Status:** APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)  
**Responsável SDD:** Ênio (Tech Lead) | **Produto:** Loraynne | **QA:** Plinio

---

## 1. Objetivo
1. **Enriquecer o elenco real do Santa Cruz (`V10`):** buscar na API-Football v3 (temporadas 2026 e 2025, incluindo ligas nacionais e exterior) estatísticas oficiais reais dos **11 atletas do Santa Cruz** que ainda estavam `Sem stats 2026` — mantendo 100% de rigor (zero invenção, liga/temporada explícita no `source_note`).
2. **Radar ágil & honesto:** adicionar **busca instantânea por nome/clube** (`search`) nos 1.180 atletas do Radar e corrigir `onlyClubNeeds` / `intentCounts.clubNeeds` para filtrar **estritamente carências `HIGH`** (não mais `HIGH + MEDIUM`).
3. **Campinho Protagonista + Simulador `Elenco Atual × XI Projetado`:** elevar o Campinho para a entrada principal do Raio-X (visão mestre-detalhe filtrando o elenco por posição) e permitir simular reforços (Shortlist + Top 3 do Radar na posição) vendo o **Antes × Depois do XI** na hora!

---

## 2. Escopo — Aldo (Flyway `V10` + Backend Java)
- **Imutabilidade:** NUNCA alterar `V1`–`V9` nem expor `API_FOOTBALL_KEY`.
- **`V10__enrich_remaining_santa_cruz_players.sql`:**
  - Pesquisar na API-Football v3 (chave em `..\.env`) os 11 atletas restantes da `V4`: `Gabriel Souza`, `Gabriel Mesquita`, `William Alves`, `Ricardo Graça` (ex-Júbilo Iwata-JAP), `Thiago Ennes`, `Guilherme Sityá` (ex-Konyaspor-TUR), `Fernandinho` (ex-Ferroviária), `Vini Hora`, `Everaldo`, `Renato`, `André Bava` (ex-Arda Kardzhali-BUL).
  - Para cada correspondência **inequívoca** (nome + clube anterior/atual + posição compatível), gerar `UPDATE players SET birth_date = ..., height_cm = ...` (quando oficial) e `INSERT INTO player_season_summaries (...)` com `data_confidence = 'OFFICIAL'`, `data_source = 'API-Football v3'`, `source_note = 'Estatísticas oficiais (<Liga> <Ano> — API-Football v3)'`, os 9 KPIs modernos quando presentes e `prev_season_year/matches/minutes` se encontrados em 2025.
  - Se um atleta não tiver correspondência inequívoca na API-Football, **não inventar nada**.
- **Busca por Nome & `onlyClubNeeds` estrito `HIGH` (`ScoutingController`, `ScoutingRecommendationService`):**
  - Adicionar `@RequestParam(required = false) @Size(max = 80) String search` em `GET /api/v1/scouting/recommendations` (filtro case-insensitive em `player.name` ou `club.name`, in-memory sem SQL dinâmico).
  - Restringir `onlyClubNeeds` e `intentCounts.get("clubNeeds")` **exclusivamente a posições com `gapSeverity == Priority.HIGH`** no clube-alvo.
- **Testes:** atualizar `ScoutingApiIntegrationTest` cobrindo `search`, `onlyClubNeeds` estrito `HIGH` e a nova cobertura da `V10`. Rodar `mvn test` 100% verde.

---

## 3. Escopo — Frederico (Frontend — Busca no Radar & Campinho Simulador)
- **Zero alteração em `backend-java/` ou `etl-python/`.**
- **Busca rápida no Radar (`api/client.ts`, `pages/ScoutingRadarPage.tsx`):**
  - Adicionar `search?: string` em `scoutApi.getRecommendations(...)`.
  - Input de busca rápida (`maxLength={80}`, debounce `250ms`, botão limpar) no topo do Radar + atualizar texto da pílula para `"Carências críticas (N)"`.
- **Campinho Protagonista + Simulador `Elenco Atual × XI Projetado` (`pages/SquadAnalysisPage.tsx`, `components/SquadPitchView.tsx`):**
  - Definir `Campinho & Profundidade` como a **1ª sub-aba padrão** do Raio-X (ou integrar filtro mestre-detalhe: clicar em uma posição no campinho/matriz destaca e lista os atletas daquela posição logo abaixo).
  - Adicionar o **Simulador de Reforços no 11** em `SquadPitchView.tsx`:
    - Toggle **`Elenco Atual | XI Projetado`**;
    - Ao clicar em qualquer vaga no modo `XI Projetado` (ou no botão `+ Simular reforço`), abre um painel limpo listando alvos da **Shortlist** do usuário + **Top 3 do Radar naquela posição** (carregados sob demanda via `scoutApi.getRecommendations({ clubId, position, limit: 3 })`);
    - Ao escolher um reforço para uma ou mais vagas, atualiza o campinho na hora com selo Coral **`SIMULADO`**, exibe o card **Antes × Depois do XI Titular** (Idade média, Minutagem média, Nota Média e vagas preenchidas) + botão `"Resetar simulação"` e botão `"Abrir Dossiê"`.
- **Validação:** `npm run build` (`tsc -b && vite build`) com **0 erros**, WCAG 2.2 AA, zero `dangerouslySetInnerHTML`.
