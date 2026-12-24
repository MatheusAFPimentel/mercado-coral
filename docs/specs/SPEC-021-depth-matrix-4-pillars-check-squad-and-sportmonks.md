# SPEC-021 — Matriz de Profundidade 2.0 (4 Pilares Série B), Rotina `check-squad` & Suporte Complementar Sportmonks

- **Status:** APROVADA (Ênio — Tech Lead & SDD | Loraynne — PM)
- **Sprint:** 17.6 (Pré-Go-Live)
- **Origem:** Solicitação do usuário + Auditoria de Produto (Loraynne)

---

## 1. Matriz de Profundidade 2.0 — 4 Pilares de Série B (`SquadPitchView.tsx` + `SquadAnalysisService.java`)

### 1.1. Alvos Quantitativos Reais (25 Principal · 25–29 com Base)
Atualizar a meta mínima da Matriz de Profundidade de `24` para **`25` atletas** (22 de linha + 3 goleiros; faixa recomendada de temporada **25–29** incluindo transição da Base Sub-20):
- `GOL`: **3** (2 prontos + 1 3º goleiro/Sub-20)
- `ZAG`: **4** *(Eixo Central Blindado — mín. 3 opções confiáveis)*
- `LAT`: **4** (2 LD + 2 LE com perfis complementares)
- `VOL`: **4** *(Eixo Central Blindado — mín. 3 no miolo)* — **aumentado de 3 para 4**
- `MEI`: **3** (2 prontos + 1 opção/polivalente)
- `PON`: **4** (2 por lado/perfil)
- `ATA`: **3** *(Eixo Central Blindado — mín. 3 confiáveis)*

### 1.2. Regras dos 4 Pilares na Interface (`SquadPitchView.tsx`)
Sem quebrar contratos existentes do backend, enriquecer a leitura da Matriz de Profundidade:
1. **Regra dos dois por posição / Prontos vs. Base:**
   - Exibir claramente em cada linha quantos atletas são **profissionais** vs. **Base Sub-20** (`youthPromoted`) quando houver Sub-20 no setor (ex.: `2 Pro + 1 Base`).
   - A contagem principal de pips continua transparente (`totalPlayers / recommended`), mas o badge de severidade vem do backend (`gapSeverity`), que já não deixa Sub-20 sem minutagem pro mascarar carência de titular.
2. **Eixo Central Blindado (`ZAG`, `VOL`, `ATA`):**
   - Marcar os setores `ZAG`, `VOL` e `ATA` com tag discreta **`Eixo`** (tooltip: *"Eixo central blindado: exige ao menos 3 opções confiáveis na Série B por desgaste e cartões"*).
   - No resumo superior da Matriz, exibir indicador direto do **Eixo Central (`ZAG/VOL/ATA`)**: quantos desses 3 setores têm `>= 3` opções profissionais/confiáveis.
3. **Polivalência (`secondaryPosition`):**
   - Calcular para cada posição quantos atletas do elenco têm aquela função como `secondaryPosition` (ex.: `secondaryCoverCount`).
   - Exibir pill discreto **`+X poliv.`** (com tooltip listando os nomes, ex.: *"Cobre a função via posição secundária: Ricardo Graça"*) — **sem somar na meta cheia**, exatamente conforme regra da Loraynne.
4. **Transição da Base Sub-20 (`4–6` atletas):**
   - Exibir no resumo da Matriz o indicador **`Base Sub-20: X / 4–6`** (hoje `6/4–6` — verde quando entre 4 e 6), deixando claro que a 3ª linha da matriz está coberta sem pesar na folha.

### 1.3. Backend (`SquadAnalysisService.java`)
- Alinhar `balancedThreshold = 3` para `ATA` (Eixo Central Blindado, igualando `ZAG`, `VOL`, `ATA` com mínimo de 3 opções confiáveis para atingir `LOW` sem ressalvas), sem alterar contratos DTO existentes. O frontend consome `reliablePlayers` de `PositionGapDto` como fonte única da verdade.

---

## 2. Rotina de Verificação do Elenco (`check-squad`) & Suporte Complementar à Sportmonks (`etl-python/`)

### 2.1. Configuração Segura (`config.py` + `.env.example`)
- Adicionar em `Settings` (`etl-python/scout_etl/config.py`):
  - `sportmonks_api_token: str` (`SPORTMONKS_API_TOKEN`, default `""`)
  - `sportmonks_base_url: str` (`SPORTMONKS_BASE_URL`, default `"https://api.sportmonks.com/v3/football"`)
- Documentar `SPORTMONKS_API_TOKEN=` e `SPORTMONKS_BASE_URL=` no `.env.example` (nunca commitar tokens reais).

### 2.2. Cliente Sportmonks (`etl-python/scout_etl/sportmonks_client.py`)
- Criar cliente HTTP com `httpx` usando autenticação **exclusivamente** via header `Authorization` (nunca via query param na URL, e garantindo que exceções/logs nunca exponham headers ou o token):
  - `fetch_team_squad(team_id: int) -> list[ExternalSquadPlayer]` usando `/squads/teams/{team_id}?include=player;position`
  - `fetch_team_transfers(team_id: int) -> list[dict]` usando `/transfers/teams/{team_id}`
- Normalização de nomes e posições para o padrão interno (`GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `PON`, `ATA`).

### 2.3. Comando `check-squad` (`etl-python/scout_etl/cli.py`)
- Novo subcomando `check-squad`:
  - `--provider {api-football,sportmonks}` (default: `api-football`)
  - `--team-id <int>` (ID do Santa Cruz na API escolhida; default `148` para API-Football se omitido)
  - `--season <int>` (default `2026`, usado na API-Football)
  - `--api-url <url>` (default `http://localhost:8080`, lê `/api/v1/clubs/focus` + `/api/v1/clubs/{id}/squad-analysis`) ou `--database-url <dsn>` (PostgreSQL), mantendo o modo estritamente *read-only*.
- **Saída clara no terminal:**
  - Lista **Novidades na API (não estão no ScoutCoral)** — possíveis contratações ou promovidos da base;
  - Lista **No ScoutCoral mas ausentes na API** — possíveis saídas/empréstimos;
  - Lista **Em ambos** (confirmados).
  - Não altera o banco automaticamente (modo *dry-run / auditoria segura* para nunca sujar dados sem revisão).

---

## 3. Critérios de Aceite & Testes
1. `pytest` em `etl-python/` cobrindo `SportmonksClient` (mock HTTP) e `check-squad` diff (entradas, saídas, matches) 100% verde.
2. `mvn test` em `backend-java/` 100% verde.
3. `npm run build` em `frontend/` com `0` erros.
4. Validação visual ao vivo (Plinio) da Matriz de Profundidade 2.0 (`25` alvo, `Eixo`, `+X poliv.`, `Base Sub-20: 6/4–6`).
