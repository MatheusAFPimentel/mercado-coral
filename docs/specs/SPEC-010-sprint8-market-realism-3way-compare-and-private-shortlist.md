# SPEC-010 — Sprint 8: Filtro de Realismo de Mercado, Comparador 3 Vias & Caderno de Janela

**Status:** APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)  
**Responsável SDD:** Ênio (Tech Lead) | **Produto:** Loraynne | **AppSec:** Rildo | **QA:** Plinio

---

## 1. Objetivo
1. **Calibração de Realismo de Mercado (Crítico):** eliminar indicações fora da realidade financeira/esportiva do Santa Cruz (ex.: Vitor Roque, Rollheiser, titulares/protagonistas da Série A) usando regras 100% objetivas sobre os dados reais (sem inventar salários!), mantendo toggle opcional para visualizar alvos difíceis.
2. **Corrigir busca de Volantes (`VOL`) no Radar:** incluir `MEI` da API-Football com perfil marcador real (`desarmes+interceptações >= 2.0/90` ou `duelos >= 55%`) quando o usuário buscar `VOL`.
3. **Comparador 3 Vias (`Finalista A × Finalista B × Titular do Santa`):** decisão executiva lado a lado com percentis da Série B, arquétipo tático e PDF de 1 página.
4. **Shortlist Privada & Caderno de Janela (PDF):** campos privados por usuário (`consultedSalaryRange`, `negotiationStage`) marcados como **`Informado pelo Usuário`**, com checkbox explícito de privacidade (desmarcado por padrão) antes de imprimir o Caderno de Janela.

---

## 2. Escopo — Aldo (Flyway `V11` + Backend Java)
- **Imutabilidade:** NUNCA alterar `V1`–`V10`. Criar `V11__shortlist_private_negotiation_fields.sql` adicionando `consulted_salary_range VARCHAR(120)` e `negotiation_stage VARCHAR(40)` em `scouting_shortlists`.
- **Realismo de Mercado (`MarketRealism` enum: `REALISTIC`, `STRETCH`, `UNREALISTIC`):**
  - Regra objetiva para atletas da **Série A (`tier_level == 1`)**:
    - **`UNREALISTIC`** (Fora da realidade — bloqueado quando `realisticOnly=true`):
      - Protagonista na Série A: `matchesStarted >= 10` **OU** `(goals + assists) >= 5` **OU** `(avgRating >= 7.05 && totalMinutes >= 700)` **OU** `(clube G12/elite da Série A && age >= 24 && matchesStarted >= 6)`.
      - Clubes G12/elite da Série A (normalizado lowercase): Palmeiras, Flamengo, Botafogo, Atlético-MG / Atletico-MG, Cruzeiro, São Paulo / Sao Paulo, Corinthians, Santos, Fluminense, Internacional, Grêmio / Gremio, Bahia, Vasco, Red Bull Bragantino.
    - **`STRETCH`** (Negociação difícil):
      - Clube G12/elite da Série A com `age >= 24` (mesmo com poucos jogos) **OU** `matchesStarted` entre `7` e `9` na Série A **OU** `(avgRating >= 6.95 && totalMinutes >= 500)` na Série A.
    - **`REALISTIC`** (Alvo realista para Série B / Santa Cruz):
      - Todos os atletas de **Série B (`tier 2`)** e **Série C (`tier 3`)**, **E** atletas da **Série A (`tier 1`)** com perfil genuíno de empréstimo/rodagem (`age <= 23 && matchesStarted <= 6 && (goals+assists) <= 3`, ou clubes não-G12 da Série A com `matchesStarted <= 6` e sem protagonismo).
  - Query param `@RequestParam(required = false) Boolean realisticOnly` em `GET /api/v1/scouting/recommendations` (default `true` quando `search` estiver vazio; quando `search` for informado e `realisticOnly == null`, permite exibir todos com o selo de realismo para não esconder quem o usuário buscou pelo nome!).
  - Expor `MarketRealism marketRealism` e `String realismReason` em `RecommendedPlayerDto`.
- **Volantes (`VOL`) no Radar:** quando `position == VOL`, incluir também atletas `MEI` cujo `(tacklesPer90 + interceptionsPer90) >= 2.0` ou `duelsWonPct >= 55.0`.
- **Comparador 3 Vias (`PlayerController` + `PlayerComparisonService`):**
  - `GET /api/v1/players/compare-head-to-head?clubId=1&playerAId=...&playerBId=...&profile=BALANCED` (leitura pública, `@Positive` em todos os IDs, `playerAId != playerBId` senão `422 BusinessRuleException`).
  - Retorna `HeadToHeadComparisonResponse`: `targetClub`, `profile`, `PlayerComparisonResponse playerA`, `PlayerComparisonResponse playerB`, `String executiveVerdict` (resumo automático em português comparando prontidão vs. potencial/idade/nota).
- **Shortlist Privada (`ShortlistService`, `ShortlistUpsertRequest`, `ShortlistItemDto`):**
  - Adicionar `consultedSalaryRange` (`@Size(max = 120)`) e `negotiationStage` (`@Size(max = 40)`), isolados estritamente por `user_id` do JWT, **nunca** logando `consultedSalaryRange` em logs!
- **Testes:** `mvn test` 100% verde (testando bloqueio de estrelas Série A com `realisticOnly=true`, `position=VOL` retornando volantes reais, `compare-head-to-head` `200`/`422`, e persistência isolada de `consultedSalaryRange`).

---

## 3. Escopo — Frederico (Frontend — Realismo, Comparador 3 Vias & Caderno de Janela)
- **Zero alteração em `backend-java/` ou `etl-python/`.**
- **Radar (`ScoutingRadarPage.tsx`):**
  - Toggle **`Só alvos realistas para o Santa`** (ligado por padrão!).
  - Exibir badge discreto quando `marketRealism === "STRETCH"` (`Negociação difícil`) ou `"UNREALISTIC"` (`Fora da realidade`) com tooltip de `realismReason`.
  - Botão discreto **`+ A×B`** nos cards para selecionar até 2 jogadores (barra flutuante no rodapé: `"Comparar 2 finalistas →"`).
- **Comparador 3 Vias (`pages/HeadToHeadComparePage.tsx`):**
  - Tela executiva lado a lado: **Finalista A × Finalista B × Titular de referência do Santa Cruz** (FitScore, selo de realismo, Nota Média, KPIs modernos da posição destacando em verde quem vence cada linha, percentis Série B, Arquétipo Tático e Veredito Executivo) + botão **"Exportar Comparativo A×B (PDF)"** (`@media print`).
- **Shortlist Privada & Caderno de Janela (`pages/ShortlistPage.tsx`):**
  - Campos privados inline editáveis (`Faixa salarial consultada` + `Estágio da conversa`) com selo **`Informado pelo Usuário`**.
  - Seleção de 2 atletas da Shortlist para abrir direto o **Comparador A × B**.
  - Botão **"Exportar Caderno de Janela (PDF)"** com checkbox de privacidade **desmarcado por padrão**: *"Incluir notas e faixas salariais privadas no PDF"* (garantindo segurança AppSec do Ênio/Rildo!).
- **Validação:** `npm run build` (`tsc -b && vite build`) com **0 erros**.
