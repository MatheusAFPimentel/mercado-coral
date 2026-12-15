# SPEC-002 — Foco Exclusivo no Santa Cruz FC, Proveniência Explícita (Zero Dados Inventados), ETL API-Football Real e Autenticação Pública (Building in Public)

| Campo | Valor |
|---|---|
| **ID da Especificação** | `SPEC-002` |
| **Sprint** | Sprint 3 — Building in Public MVP |
| **Projeto** | ScoutCoral (Temporada 2027 · Santa Cruz FC) |
| **Autor / Aprovador** | Ênio (Tech Lead & Arquiteto de Software) |
| **Implementadores Designados** | **Aldo** (Backend Java + Flyway + ETL Python) e **Frederico** (Frontend React/TS) |
| **Validação de Segurança** | **Rildo** (Security Engineer — Seção 7) |
| **Homologação / QA** | **Plinio** (QA Engineer — Seção 8) |
| **Data** | 2026-12-15 |
| **Status** | **APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)** |

---

## 1. Contexto, Diretrizes Inegociáveis e Objetivos

O ScoutCoral entra em fase **Building in Public** com foco exclusivo no **Santa Cruz FC**. Para publicar a plataforma com integridade jornalística, técnica e de segurança, ficam estabelecidas três diretrizes inegociáveis:

1. **Foco Total no Santa Cruz FC:**
   - O MVP público analisa **exclusivamente o Santa Cruz FC** (`external_id = 'club-sta'`).
   - Remover o seletor de múltiplos clubes da UI. Outros clubes existem no banco apenas como origem/clube atual de atletas no Radar de Mercado.
2. **ZERO DADOS INVENTADOS + Proveniência Explícita (Regra de Ouro):**
   - É **estritamente proibido** inventar atletas, estatísticas, salários, idades ou datas de contrato.
   - Toda entidade analítica (`players`, `player_stints`, `player_season_summaries`) passa a carregar metadados formais de proveniência (`data_confidence`, `data_source`, `source_note`).
   - `salary_tier_estimate`, `contract_until`, `birth_date`/`age` e estatísticas de temporada são **nullable** e tratados graciosamente pelo `FitScoreCalculator`, serviços e UI sem preencher valores fictícios.
   - O seed fictício da `V2` é limpo via nova migração `V4` (nunca mutar `V1` ou `V2`!) e substituído pelos **18 atletas reais do elenco 2027 do Santa Cruz FC** apurados em fontes públicas (dez/2026), com **zero linhas inventadas** em `player_season_summaries`.
   - O ingestor `--source api-football` em `etl-python/scout_etl/` é implementado de verdade para popular estatísticas oficiais (`OFFICIAL` / `API-Football v3`) assim que o usuário informar `API_FOOTBALL_KEY`.
3. **Login Público Simples (Building in Public) com Segurança AppSec:**
   - **Leitura 100% aberta** (sem login): Raio-X do Santa Cruz, Radar de Mercado e Comparativo.
   - **Cadastro/Login público simples** (JWT HS256 + BCrypt) para qualquer torcedor ou analista salvar sua própria **Shortlist** e anotações, com isolamento real por `user_id` no banco (fim de qualquer risco de IDOR entre usuários).

---

## 2. Arquitetura Geral e Divisão de Responsabilidades

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                         SEPARAÇÃO DE ESCOPO (SPRINT 3)                       │
├──────────────────────────────────────┬───────────────────────────────────────┤
│ ALDO (Backend Java + Flyway + ETL)   │ FREDERICO (Frontend React + TS)       │
├──────────────────────────────────────┼───────────────────────────────────────┤
│ 1. Flyway V3 (Proveniência + Users + │ 1. Remover seletor de clubes (fixar   │
│    Shortlist por user_id + nullable) │    Santa Cruz FC na AppShell)         │
│ 2. Flyway V4 (Limpar V2 + 18 atletas │ 2. Banner de transparência no topo    │
│    reais Santa Cruz 2027 + 0 stats)  │ 3. AuthContext + Modal Login/Cadastro │
│ 3. Spring Security + JWT HS256 +     │    + botão sidebar + tratamento 401   │
│    BCrypt + /api/v1/auth/*           │ 4. Badges de Proveniência (Oficial /  │
│ 4. Isolamento user_id em Shortlist + │    Notícia / Estimativa / Indisp.)    │
│    proteção de escrita em ClubNeeds  │ 5. Renderização graciosa de NULLs     │
│ 5. FitScoreCalculator + Services     │    ("Não divulgado" / "Aguardando     │
│    resilientes a NULLs e sem stats   │    sincronização API-Football")       │
│ 6. GET /api/v1/clubs/focus           │ 6. Atualizar types/scout.ts e         │
│ 7. ETL --source api-football real    │    api/client.ts (Bearer token)       │
│ 8. Testes unitários e de integração  │ 7. Build limpo + @media print intacto │
└──────────────────────────────────────┴───────────────────────────────────────┘
```

### Ordem de Dependência
- **Aldo** entrega primeiro o contrato de banco (`V3`, `V4`), entidades/DTOs, endpoints `/api/v1/auth/*`, `/api/v1/clubs/focus` e isolamento de Shortlist.
- **Frederico** pode desenvolver em paralelo contra os contratos JSON definidos na **Seção 4** desta SPEC, validando a integração ponta a ponta assim que a API de Aldo subir.

---

## 3. Especificação de Banco de Dados e Migrações Flyway (ALDO)

> **Regra Inegociável de Governança:** **NUNCA editar `V1__create_schema.sql` nem `V2__seed_santa_cruz_mvp.sql`.** Toda alteração de schema e dados deve ocorrer via novas migrações `V3` e `V4`, 100% compatíveis com **PostgreSQL 16** e **H2 em modo PostgreSQL** (`MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE`).

### 3.1. Migração `V3__data_provenance_and_public_auth.sql`

1. **Enum lógico de proveniência (`data_confidence`):**
   - Valores permitidos (via `CHECK` constraint): `'OFFICIAL'`, `'NEWS_RUMOR'`, `'ESTIMATE'`, `'UNAVAILABLE'`.
2. **Colunas de proveniência em `players`, `player_stints` e `player_season_summaries`:**
   - Adicionar em cada uma das 3 tabelas:
     - `data_confidence VARCHAR(20) NOT NULL DEFAULT 'UNAVAILABLE' CHECK (data_confidence IN ('OFFICIAL', 'NEWS_RUMOR', 'ESTIMATE', 'UNAVAILABLE'))`
     - `data_source VARCHAR(120)`
     - `source_note VARCHAR(300)`
3. **Tornar `salary_tier_estimate` nullable em `player_stints`:**
   - `ALTER TABLE player_stints ALTER COLUMN salary_tier_estimate DROP NOT NULL;`
   - `ALTER TABLE player_stints ALTER COLUMN salary_tier_estimate SET DEFAULT NULL;`
   - *(Nota técnica: a constraint `CHECK (salary_tier_estimate BETWEEN 1 AND 5)` criada em `V1` já aceita `NULL` em SQL padrão tanto no PostgreSQL 16 quanto no H2).*
4. **Tabela `users`:**
   ```sql
   CREATE TABLE users (
       id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
       name VARCHAR(100) NOT NULL,
       email VARCHAR(160) NOT NULL UNIQUE,
       password_hash VARCHAR(100) NOT NULL,
       created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
   );
   ```
5. **Isolamento por `user_id` em `scouting_shortlists`:**
   - Como `scouting_shortlists` não possui dados semeados em `V2` e a constraint `UNIQUE (club_need_id, player_id)` de `V1` é anônima (com nomes gerados diferentes entre H2 e PostgreSQL), **recriar** `scouting_shortlists` em `V3` de forma determinística:
   ```sql
   DROP TABLE scouting_shortlists;

   CREATE TABLE scouting_shortlists (
       id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
       user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
       club_need_id BIGINT NOT NULL REFERENCES club_needs(id) ON DELETE CASCADE,
       player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
       fit_score NUMERIC(5, 2) NOT NULL,
       score_breakdown_json TEXT,
       status VARCHAR(20) NOT NULL DEFAULT 'WATCHING'
           CHECK (status IN ('SUGGESTED', 'WATCHING', 'CONTACTED', 'DISCARDED')),
       analyst_notes VARCHAR(500),
       updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
       UNIQUE (user_id, club_need_id, player_id)
   );

   CREATE INDEX idx_shortlists_user_id ON scouting_shortlists(user_id);
   ```

### 3.2. Migração `V4__santa_cruz_2027_real_public_roster.sql`

1. **Limpeza completa dos dados fictícios de demonstração da `V2`:**
   ```sql
   DELETE FROM scouting_shortlists;
   DELETE FROM club_needs;
   DELETE FROM player_season_summaries;
   DELETE FROM player_match_stats;
   DELETE FROM matches;
   DELETE FROM player_stints;
   DELETE FROM players;
   ```
   - Manter `competitions`, `seasons` (2027) e `clubs` (com `Santa Cruz FC`, `external_id = 'club-sta'`, `budget_tier = 2`).
2. **Carga exclusiva dos 18 atletas reais do elenco 2027 do Santa Cruz FC (dez/2026):**
   - **Remanescentes (6):**
     | `external_id` | Nome | Posição (`primary_position`) | `data_confidence` | `data_source` | `source_note` |
     |---|---|---|---|---|---|
     | `sta-2027-gabriel-souza` | Gabriel Souza | `GOL` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-thiago-ennes` | Thiago Ennes | `LAT` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-william-alves` | William Alves | `ZAG` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-renato` | Renato | `ATA` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-vini-hora` | Vini Hora | `PON` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-everaldo` | Everaldo | `PON` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
   - **Reforços anunciados / noticiados (12):**
     | `external_id` | Nome | Posição (`primary_position`) | `data_confidence` | `data_source` | `source_note` |
     |---|---|---|---|---|---|
     | `sta-2027-matheus-albino` | Matheus Albino | `GOL` | **`OFFICIAL`** | `Santa Cruz FC Oficial` | `Anúncio oficial do Santa Cruz FC (dez/2026)` |
     | `sta-2027-gabriel-mesquita` | Gabriel Mesquita | `GOL` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-ricardo-graca` | Ricardo Graça | `ZAG` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-ricardo-silva` | Ricardo Silva | `ZAG` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-igor-inocencio` | Igor Inocêncio | `LAT` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-guilherme-sitya` | Guilherme Sityá | `LAT` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-savio` | Sávio | `LAT` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-fernandinho` | Fernandinho | `VOL` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-kauan-lindes` | Kauan Lindes | `MEI` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-anselmo-ramon` | Anselmo Ramon | `ATA` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-helio-borges` | Hélio Borges | `PON` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
     | `sta-2027-andre-bava` | André Bava | `ATA` | `NEWS_RUMOR` | `Imprensa esportiva` | `Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)` |
3. **Regras rígidas para os 18 registros na `V4`:**
   - `birth_date = NULL` (a menos que validada em fonte oficial — para garantir 0% de erro/invenção, usar `NULL` na `V4` e deixar o ETL da API-Football preencher datas oficiais).
   - `secondary_position = NULL`, `preferred_foot = NULL`, `height_cm = NULL`, `photo_url = NULL`.
   - Em `player_stints` (vinculados ao `club-sta` na temporada `comp-sb` / `2027`):
     - `shirt_number = NULL`
     - `contract_until = NULL`
     - `salary_tier_estimate = NULL`
     - `availability_status = 'ACTIVE'`
     - `data_confidence`, `data_source` e `source_note` espelhando a tabela acima (`OFFICIAL` para Matheus Albino; `NEWS_RUMOR` para os demais).
   - **ZERO inserções em `player_season_summaries`!** (`SELECT COUNT(*) FROM player_season_summaries` deve retornar `0` após `V4`).
4. **Carências iniciais do Santa Cruz FC (`club_needs`):**
   - Inserir 2 carências objetivas baseadas estritamente na contagem real do elenco de 18 nomes (sem mencionar estatísticas inventadas):
     - `VOL` (`HIGH`, `min_minutes_pct = 50.00`, `max_age = 30`, `max_salary_tier = 2`, `notes = 'Apenas 1 volante listado no elenco público 2027 (Fernandinho).'`)
     - `MEI` (`HIGH`, `min_minutes_pct = 50.00`, `max_age = 30`, `max_salary_tier = 2`, `notes = 'Apenas 1 meia listado no elenco público 2027 (Kauan Lindes).'`)

---

## 4. Especificação de Backend Java (ALDO)

### 4.1. Domínio e Entidades JPA
- Criar enum `DataConfidence` (`OFFICIAL`, `NEWS_RUMOR`, `ESTIMATE`, `UNAVAILABLE`) em `com.scoutcoral.domain`.
- Adicionar campos `dataConfidence`, `dataSource`, `sourceNote` nas entidades `Player`, `PlayerStint` e `PlayerSeasonSummary`.
- Alterar `PlayerStint.salaryTierEstimate` para `Integer` nullable (`@Column(name = "salary_tier_estimate")`).
- Criar entidade `User` (`users`) em `com.scoutcoral.domain.User` + `UserRepository` (`findByEmailIgnoreCase`, `existsByEmailIgnoreCase`).
- Adicionar relacionamento `@ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "user_id") private User user;` em `ScoutingShortlist` e atualizar `ScoutingShortlistRepository` para filtrar **sempre** por `userId` (`findByUserIdAndClubId`, `findByUserIdAndClubNeedIdAndPlayerId`, `findByIdAndUserId`).

### 4.2. Autenticação & Segurança (Spring Security + JWT HS256 + BCrypt)
- **Dependências no `pom.xml`:**
  - `org.springframework.boot:spring-boot-starter-security`
  - `io.jsonwebtoken:jjwt-api:0.12.6`, `jjwt-impl:0.12.6` (runtime), `jjwt-jackson:0.12.6` (runtime)
  - `org.springframework.security:spring-security-test` (test)
- **Configuração (`application.yml` e `application-postgres.yml`):**
  - `app.security.jwt.secret`: `${JWT_SECRET:dev-only-insecure-secret-change-in-production-32bytes-min}` (em perfil `postgres` exigir `JWT_SECRET` via env ou lançar `IllegalStateException` no boot se ausente/menor que 32 bytes; em `dev`, logar `WARN` explícito).
  - `app.security.jwt.expiration-hours`: `24`.
- **Regras de autorização (`SecurityFilterChain`):**
  - `SessionCreationPolicy.STATELESS`, `csrf.disable()`, CORS habilitado com `Authorization` em `allowedHeaders` (`CorsConfig.java` + `SecurityConfig.java`).
  - Headers de segurança: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
  - **Públicos (`permitAll`):**
    - `POST /api/v1/auth/register`
    - `POST /api/v1/auth/login`
    - `GET /api/v1/clubs/**`
    - `GET /api/v1/scouting/recommendations`
    - `GET /api/v1/players/*/compare`
    - `GET /swagger-ui.html`, `GET /swagger-ui/**`, `GET /v3/api-docs/**`
  - **Autenticados (`authenticated`):**
    - `GET /api/v1/auth/me`
    - `GET`, `PUT`, `DELETE /api/v1/scouting/shortlists/**`
    - `POST`, `PUT`, `DELETE /api/v1/clubs/*/needs/**`
  - **Qualquer outra rota:** `denyAll()` ou `authenticated()` (fail-closed).
- **Endpoints de Autenticação (`AuthController` — `/api/v1/auth`):**
  1. `POST /api/v1/auth/register`
     - Request: `{ "name": string (2..100, @NotBlank), "email": string (@NotBlank, @Email, max 160), "password": string (8..128, @NotBlank) }`
     - Normalizar email (`trim().toLowerCase(Locale.ROOT)`).
     - Se email já existir → `409 Conflict` (`ProblemDetail` com `"Já existe uma conta cadastrada com este e-mail."`).
     - Salva senha com `BCryptPasswordEncoder` (nunca texto plano).
     - Response (`201 Created`): `{ "token": "<jwt>", "expiresInSeconds": 86400, "user": { "id": 1, "name": "...", "email": "..." } }`
  2. `POST /api/v1/auth/login`
     - Request: `{ "email": string (@NotBlank, @Email), "password": string (@NotBlank) }`
     - Se usuário não existir OU senha não bater → `401 Unauthorized` com mensagem **genérica** `"E-mail ou senha inválidos."` (anti-enumeração).
     - Response (`200 OK`): `{ "token": "<jwt>", "expiresInSeconds": 86400, "user": { "id": 1, "name": "...", "email": "..." } }`
  3. `GET /api/v1/auth/me`
     - Exige `Authorization: Bearer <jwt>`.
     - Response (`200 OK`): `{ "id": 1, "name": "...", "email": "..." }` (nunca retorna `passwordHash`).

### 4.3. Foco Santa Cruz FC e Contratos de DTO Atualizados
- **Novo endpoint em `ClubController`:**
  - `GET /api/v1/clubs/focus` → retorna `ClubSummaryDto` do Santa Cruz FC (`clubRepository.findByExternalId("club-sta")`).
- **Atualização de `SquadPlayerDto` e `RecommendedPlayerDto`:**
  - `age`: `Integer` (nullable; `PlayerMetricsMapper.computeAge` retorna `null` se `birthDate == null` — **remover o fallback inventado `25`!**).
  - `salaryTierEstimate`: `Integer` (nullable; `null` = `"Não divulgado"`).
  - `hasOfficialStats`: `boolean` (`true` somente quando existe `PlayerSeasonSummary` real para o atleta/clube/temporada).
  - `matchesPlayed`, `matchesStarted`, `totalMinutes`, `goals`, `assists`: `Integer` (nullable quando `hasOfficialStats == false`).
  - `minutesPct`, `goalsPer90`, `assistsPer90`, `cardsPer90`, `consistencyScore`: `Double` (nullable quando `hasOfficialStats == false`).
  - Proveniência explícita:
    - `dataConfidence`: `DataConfidence`
    - `dataSource`: `String` (nullable)
    - `sourceNote`: `String` (nullable)
- **Atualização de `SquadAnalysisResponse`:**
  - `averageAge`: `Double` (nullable — `null` quando nenhum atleta do elenco possui `birthDate`).
  - `officialStatsCount`: `int` (quantidade de atletas do elenco que já possuem estatísticas oficiais sincronizadas).
- **Atualização de `PositionGapDto`:**
  - `averageAge`: `Double` (nullable).
  - `averageMinutesPct`: `Double` (nullable — `null` quando nenhum atleta do setor possui estatísticas oficiais).
  - **Diagnóstico honesto sem stats:**
    - Se `total == 0` → `HIGH`, `"Nenhum atleta cadastrado nesta posição."`
    - Se `total > 0` e nenhum atleta do setor tem `hasOfficialStats == true`:
      - `total == 1` → `HIGH`, `"Apenas 1 atleta listado no setor; aguardando sincronização de estatísticas oficiais (API-Football)."`
      - `total >= 2` → `MEDIUM`, `"${total} atletas listados no setor; aguardando sincronização de estatísticas oficiais (API-Football) para avaliar minutagem."`

### 4.4. Tratamento Gracioso de `NULL` no `FitScoreCalculator` e Serviços
- `FitScoreInput`:
  - `age`: `Integer` (nullable)
  - `salaryTierEstimate`: `Integer` (nullable)
  - `hasOfficialStats`: `boolean`
  - `minutesPct`, `totalMinutes`, `goalsPer90`, `assistsPer90`, `cardsPer90`, `consistencyScore`: aceitam ausência quando `hasOfficialStats == false`.
- **Regras de cálculo sem invenção:**
  1. Se `salaryTierEstimate == null`: `budgetRatio = 0.5` (neutro) e adicionar alerta em `riskAlerts`: `"Faixa salarial não divulgada — orçamento avaliado em neutro."`.
  2. Se `age == null`: `ageRatio = 0.5` (neutro) e adicionar alerta em `riskAlerts`: `"Data de nascimento não confirmada — idade avaliada em neutro."`.
  3. Se `!hasOfficialStats`: `minutesScore = 0.0`, `productionScore = 0.0`, adicionar alerta `"Sem estatísticas oficiais sincronizadas — aguardar ingestão API-Football."`.
  4. **Filtro de `maxSalaryTier` e `maxAge` no `ScoutingRecommendationService`:**
     - Quando um candidato tiver `salaryTierEstimate == null`, **não** descartá-lo silenciosamente quando o usuário estiver no filtro padrão; descartar apenas se o filtro exigir teto estrito ou mantê-lo visível com alerta de `"Não divulgado"` (preferível: se `salaryTierEstimate != null && salaryTierEstimate > effectiveMaxSalary`, filtrar; se `null`, manter candidato com alerta explícito). Mesmo princípio para `age == null`.
  5. **Isolamento de Shortlist (`ShortlistService`):**
     - `listShortlistByClub(Long userId, Long clubId)` → retorna somente itens de `userId`.
     - `upsertShortlist(Long userId, ShortlistUpsertRequest req)` → associa sempre ao `userId` autenticado.
     - `deleteShortlistEntry(Long userId, Long shortlistId, Long clubId)` → busca por `findByIdAndUserId` e valida `clubId`; se não pertencer ao usuário, lança `ResourceNotFoundException` (`404`, sem vazar existência de item alheio).
  6. **Status de Shortlist no Radar e Comparativo:**
     - Se o visitante estiver **deslogado**, `shortlistStatus = null` e `existingAnalystNotes = null`.
     - Se estiver **logado** (JWT válido presente), preencher `shortlistStatus` e `existingAnalystNotes` exclusivamente a partir da shortlist do `userId` autenticado.

---

## 5. Especificação do ETL Real `--source api-football` (ALDO)

Localização: `etl-python/scout_etl/`

1. **Novos/atualizados módulos:**
   - `models.py`: adicionar campos opcionais `data_confidence: str = "OFFICIAL"`, `data_source: str | None = None`, `source_note: str | None = None` em `Player`, `PlayerStint`, `PlayerSeasonSummary`, e tornar `Player.birth_date: str | None = None` e `PlayerStint.salary_tier_estimate: int | None = None`.
   - `api_football_ingestor.py` (NOVO):
     - Busca ligas/temporadas configuradas (`--league-ids`, ex.: `72` para Série B Brasil, e/ou `--team-id` para Santa Cruz FC) via `ApiFootballClient`.
     - Pagina `/players?league={league_id}&season={season}&page={page}` respeitando `--max-pages` (default `5` para proteger a cota diária gratuita de 100 req/dia da API-Football!).
     - Normaliza posições da API-Football (`Goalkeeper` → `GOL`, `Defender` → `ZAG`, `Midfielder` → `MEI`, `Attacker` → `ATA`), converte altura (`"185 cm"` → `185`), data de nascimento ISO, minutos, jogos, titularidades, gols, assistências, cartões e `consistency_score`.
     - Preenche **obrigatoriamente**:
       - `data_confidence = "OFFICIAL"`
       - `data_source = "API-Football v3"`
       - `source_note = f"API-Football v3 (league={league_id}, season={season})"`
       - `salary_tier_estimate = None` (nunca inventar!)
       - `contract_until = None` (nunca inventar!)
   - `db_loader.py`: atualizar `upsert_postgres` para persistir `data_confidence`, `data_source`, `source_note` e aceitar `NULL` em `birth_date`, `salary_tier_estimate` e `contract_until`.
   - `main.py`: ativar de verdade `--source api-football` com flags `--league-ids`, `--season`, `--max-pages` e `--target postgres`.
2. **Comando pronto e documentado no `README.md` e `.env.example`:**
   ```bash
   # Após configurar API_FOOTBALL_KEY no .env:
   python -m scout_etl.main --source api-football --target postgres --league-ids 72 --season 2026 --max-pages 5
   ```
   - Garantir testes unitários em `etl-python/tests/` validando a normalização de um payload real simulado da API-Football v3 (sem chamar rede nos testes) e verificando `data_confidence == "OFFICIAL"` e `salary_tier_estimate is None`.

---

## 6. Especificação de Frontend React + TypeScript (FREDERICO)

### 6.1. Foco Exclusivo no Santa Cruz FC (`AppShell.tsx` + `App.tsx`)
- **Remover completamente o `<select>` de múltiplos clubes** tanto da sidebar desktop quanto do header mobile.
- No boot do app (`App.tsx`), carregar o clube foco via `scoutApi.getFocusClub()` (`GET /api/v1/clubs/focus`).
- Na sidebar desktop, substituir o bloco de seletor por um card institucional limpo:
  - **`Santa Cruz FC`** · `Recife/PE · Temporada 2027` · badge `Building in Public`.
- No header mobile, exibir marca `ScoutCoral · Santa Cruz FC` + botão compacto de conta (`Entrar` ou iniciais/nome do usuário).

### 6.2. Banner Discreto de Transparência
- Exibir no topo da área `<main>` (com classe `no-print`), de forma discreta, legível e não intrusiva:
  > **Building in Public · Santa Cruz FC** — Nenhuma métrica é inventada; dados não públicos aparecem como *"Não divulgado"* ou marcados como *"Notícia / Imprensa"*.

### 6.3. Autenticação Pública Simples (`context/AuthContext.tsx` + `components/AuthModal.tsx`)
- **Leitura 100% aberta:** Visitantes deslogados navegam livremente em `1. Raio-X do Elenco`, `2. Radar de Mercado` e `Comparativo` (incluindo Dossiê PDF).
- **Botão na Sidebar (e Header Mobile):**
  - Deslogado: botão `"Entrar / Criar conta"` que abre `AuthModal`.
  - Logado: exibe nome do usuário + botão discreto `"Sair"`.
- **`AuthModal.tsx` (acessível, `role="dialog"`, `aria-modal="true"`, fecha com `Esc`):**
  - 2 abas limpas: **`Entrar`** (e-mail + senha) e **`Criar conta`** (nome + e-mail + senha mínima de 8 caracteres).
  - Validação clara no formulário, mensagens de erro amigáveis vindas da API (ex.: `401` `"E-mail ou senha inválidos."`, `409` e-mail já em uso).
- **Fluxo convidativo (não bloqueante):**
  - Ao clicar em `"Salvar"` (Shortlist) no Radar ou Comparativo, ou clicar em `"+ Nova Carência"` / editar / excluir carência, estando deslogado → abre `AuthModal` com mensagem contextual (ex.: *"Entre ou crie uma conta gratuita para salvar sua shortlist pessoal."*).
  - Ao abrir a aba **`3. Shortlist`** deslogado → exibe estado amigável explicando que cada torcedor/analista tem sua própria shortlist privada, com botão primário `"Entrar / Criar conta"`.
- **Cliente HTTP (`frontend/src/api/client.ts`):**
  - Anexar `Authorization: Bearer <token>` automaticamente quando houver token válido.
  - Em caso de resposta `401` em rota autenticada, limpar sessão local e acionar callback de logout (sem loops infinitos).
  - Adicionar métodos `authRegister`, `authLogin`, `authMe` e `getFocusClub`.

### 6.4. Proveniência Explícita e Renderização Graciosa de `NULL`
- **Componente `DataConfidenceBadge` em `UiPrimitives.tsx`:**
  - `OFFICIAL` → badge verde discreto `"Oficial"`
  - `NEWS_RUMOR` → badge âmbar discreto `"Notícia / Imprensa"`
  - `ESTIMATE` → badge azul/slate `"Estimativa"`
  - `UNAVAILABLE` → badge neutro `"Indisponível"`
  - Atributo `title` com `{dataSource} — {sourceNote}` para transparência imediata.
- **Renderização honesta de campos nulos (proibido exibir `0` ou `25` falso!):**
  - `age === null` → `"—"` (ou `"Não divulgada"`)
  - `contractUntil === null` → `"Não divulgado"`
  - `salaryTierEstimate === null` → `"Não divulgado"` (no lugar dos pips 1–5)
  - `hasOfficialStats === false`:
    - Na tabela do Elenco Atual (`SquadAnalysisPage.tsx`): exibir badge discreto `"Aguardando API-Football"` nas colunas de minutagem/produção em vez de `0%` / `0.00`.
    - No Radar de Mercado (`ScoutingRadarPage.tsx`): se `recommendations.length === 0` e não há atletas de mercado sincronizados, exibir estado vazio educativo explicando que nenhum dado fictício é exibido e que os atletas de mercado aparecerão assim que o ETL real (`--source api-football`) for sincronizado.
- **Preservar 100% do `SPEC-001`:**
  - Jornada em 3 passos numerados, 3 sub-abas no Raio-X, filtros progressivos no Radar, cards em 3 zonas, Comparativo + Dossiê PDF (`@media print` sem sidebar e sem banner de transparência).

---

## 7. Checklist de Segurança (Alinhamento Rildo — AppSec)

- [ ] **SEC-01 (Senhas):** Armazenamento exclusivo com `BCryptPasswordEncoder` (strength >= 10); proibido texto plano, MD5 ou SHA-1.
- [ ] **SEC-02 (Anti-enumeração no Login):** `POST /api/v1/auth/login` retorna sempre `401` `"E-mail ou senha inválidos."` para e-mail inexistente ou senha incorreta.
- [ ] **SEC-03 (JWT & Segredos):** Algoritmo explícito `HS256`, expiração `24h`, segredo via `JWT_SECRET` (>= 32 bytes); fail-fast no perfil `postgres` se ausente/fraco; nunca logar token, senha ou `API_FOOTBALL_KEY`.
- [ ] **SEC-04 (Fim do IDOR na Shortlist):** Todas as operações de `scouting_shortlists` derivam `userId` exclusivamente do `SecurityContext` (JWT verificado), **nunca** de parâmetro enviado pelo cliente. Usuário B não consegue listar, editar ou excluir itens do Usuário A (retorna `404` / lista vazia).
- [ ] **SEC-05 (Proteção de Escrita):** `POST/PUT/DELETE /api/v1/clubs/*/needs/**` e `GET/PUT/DELETE /api/v1/scouting/shortlists/**` exigem JWT válido; sem token retornam `401 Unauthorized`.
- [ ] **SEC-06 (CORS & Headers):** `CorsConfig` + `SecurityConfig` permitem `Authorization` apenas das origens configuradas em `app.cors.allowed-origins` (proibido wildcard `*` com credenciais); headers `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` ativos.
- [ ] **SEC-07 (Validação & XSS):** `@Valid` em `register`/`login`, limites de tamanho de campos, zero `dangerouslySetInnerHTML` no frontend, zero exposição de `passwordHash` em DTOs/logs, SQL 100% parametrizado no ETL Python.
- [ ] **SEC-08 (Flyway Imutável):** `V1__create_schema.sql` e `V2__seed_santa_cruz_mvp.sql` permanecem intactas (zero diff).

---

## 8. Critérios de Aceite (Verificáveis pelo Plinio — QA)

### Dados Reais & Proveniência (Regra de Ouro)
- [ ] **CA-01 (Flyway V3 + V4):** Backend sobe limpo em H2 (e compatível com PostgreSQL) executando `V1 → V2 → V3 → V4` com `hibernate.ddl-auto: validate` sem erros.
- [ ] **CA-02 (18 Atletas Reais, Zero Stats Inventadas):** `GET /api/v1/clubs/focus` retorna `Santa Cruz FC`. `GET /api/v1/clubs/{id}/squad-analysis` retorna exatamente **18 atletas** reais do elenco 2027, todos com `salaryTierEstimate = null`, `contractUntil = null`, `hasOfficialStats = false`, Matheus Albino com `dataConfidence = "OFFICIAL"` e os outros 17 com `dataConfidence = "NEWS_RUMOR"` e `sourceNote` de imprensa esportiva.
- [ ] **CA-03 (Resiliência a NULLs):** `FitScoreCalculatorTest` cobre explicitamente `salaryTierEstimate = null`, `age = null` e `hasOfficialStats = false`, sem `NullPointerException` e emitindo os alertas de risco corretos.
- [ ] **CA-04 (ETL API-Football Real):** `etl-python` possui implementação funcional de `--source api-football` com testes unitários (`pytest`) passando e validando `data_confidence = "OFFICIAL"`, `data_source = "API-Football v3"` e `salary_tier_estimate = None`.

### Autenticação Pública & Isolamento
- [ ] **CA-05 (Leitura Aberta):** Visitante sem token acessa `GET /api/v1/clubs/focus`, `squad-analysis`, `recommendations` e `compare` com HTTP `200`.
- [ ] **CA-06 (Fluxo Auth Completo):** `POST /api/v1/auth/register` cria conta (`201`), rejeita duplicado (`409`), rejeita senha < 8 chars (`400`); `POST /api/v1/auth/login` retorna JWT (`200`) e `401` genérico para credenciais inválidas; `GET /api/v1/auth/me` retorna perfil (`200` com JWT, `401` sem JWT).
- [ ] **CA-07 (Isolamento Anti-IDOR):** Teste de integração cria Usuário A e Usuário B; item salvo na shortlist por A não aparece no `GET` de B e tentativa de `DELETE` por B retorna `404`.

### Frontend & UX (Desktop `1280×800` + Mobile `390×844`)
- [ ] **CA-08 (Foco Santa Cruz FC):** Seletor de clubes removido da sidebar e do header mobile; marca e contexto exibem exclusivamente `Santa Cruz FC`.
- [ ] **CA-09 (Banner & Proveniência na UI):** Banner discreto `"Building in Public · Santa Cruz FC..."` visível no topo (oculto em `@media print`); tabela do elenco exibe badges `Oficial` (Matheus Albino) e `Notícia / Imprensa` (demais), `"Não divulgado"` para salário/contrato e `"Aguardando API-Football"` para estatísticas pendentes.
- [ ] **CA-10 (Modal de Login/Cadastro + Shortlist):** Visitante navega livremente; ao abrir `3. Shortlist` ou tentar salvar sem login, é convidado a entrar/criar conta; após cadastro/login, consegue gerenciar sua shortlist normalmente e fazer logout.
- [ ] **CA-11 (Builds & Testes):** `mvn test` (backend), `pytest` (etl-python) e `npm run build` (frontend) passam 100% com zero erros.

---

## 9. Decisão de Governança

A especificação `SPEC-002` está **APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)**.
- **Aldo** executa as Seções 3, 4 e 5 (Flyway `V3`/`V4`, Backend Java + Spring Security/JWT + Proveniência/NULLs + ETL `--source api-football` + testes).
- **Frederico** executa a Seção 6 (Foco Santa Cruz FC, Banner de transparência, Auth UI/Modal, Badges de proveniência e renderização graciosa de NULLs).
- Após as entregas, o ciclo segue obrigatoriamente para revisão técnica (**Ênio**), auditoria AppSec (**Rildo**) e homologação QA (**Plinio**).
