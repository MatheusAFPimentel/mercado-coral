# SPEC-023 — Diagnóstico por Posição (Entrega Incremental 1: `ZAG` — Zagueiros)

- **Status:** ESPECIFICAÇÃO FUNCIONAL APROVADA (Loraynne + Decisões do Usuário) — Em Planejamento Técnico (Etapa 2 — Ênio)
- **Escopo:** Exclusivamente `ZAG` (Zagueiros). Não replicar para `GOL`, `LAT`, `VOL`, `MEI`, `PON` ou `ATA` antes da homologação de `ZAG`.

---

## 1. Objetivo
Dar ao Executivo de Futebol e à Comissão Técnica uma leitura honesta, rápida e auditável da zaga (`ZAG`) ao clicar no setor na Matriz de Profundidade — separando **volume numérico**, **nível esportivo real**, **hierarquia de elenco**, **risco contratual/médico** e **buracos de dado** — para decidir se precisa contratar e já ir ao Radar/Meta com os critérios preenchidos.

---

## 2. Jornada do Usuário (`ZAG`)
1. Usuário clica em **`ZAG` (Zagueiro)** na Matriz de Profundidade.
2. Abre o painel de **Diagnóstico de Zagueiros (`ZAG`)** exibindo o **Diagnóstico final** (multi-problema, sem nota artificial) e as **5 dimensões** com os atletas reais (`Ricardo Silva`, `Ricardo Graça`, `William Alves`, `Luciano Bico`).
3. No rodapé do painel:
   - **Criar Meta de `ZAG`** (ou **Editar Meta de `ZAG`** se já existir `ClubNeed` para `ZAG`, sem duplicar; visível para `ADMIN`).
   - **Buscar Zagueiros no Radar** → navega para `?tab=radar&pos=ZAG...` com os critérios aplicados.

---

## 3. As 5 Dimensões Aplicadas a `ZAG`

### 3.1 Cobertura Quantitativa
- Meta do setor (`idealCount`): `4` zagueiros (2 titulares + 2 reposições).
- Separar **Profissionais** (`youthPromoted = false`) de **Base Sub-20** (`youthPromoted = true`).
- Polivalência (`secondaryPosition = 'ZAG'`): exibir como informação auxiliar (`+X poliv.`), sem somar nos `4` da meta.

### 3.2 Qualidade Esportiva (`ZAG`)
Métricas reais usadas (exclusivas do banco/API):
- `avgRating` (`>= 6,8` sólido; `6,5–6,79` regular; `< 6,5` abaixo)
- `duelsWonPct` (`>= 60%` forte; `50–59,9%` regular; `< 50%` abaixo)
- `tacklesPer90 + interceptionsPer90` (`>= 2,0` bom; `1,5–1,99` regular; `< 1,5` baixo)
- `passAccuracy` (`>= 85%` boa saída; `78–84,9%` regular; `< 78%` abaixo)
- **Integridade:** `null` nunca vira `0` (exibir `—`); amostra mínima para julgar qualidade: **`totalMinutes >= 450`** em 2026.

### 3.3 Profundidade (Hierarquia Objetiva)
- **Titular:** `youthPromoted = false` E (`totalMinutes >= 900` em 2026 com `minutesPct >= 50%`) E (`avgRating >= 6,7` ou `>= 2` métricas técnicas na faixa sólida/regular). *(Se 2026 estiver curto mas `prevSeasonMinutes >= 1800`, sinalizar como `Candidato a Titular (lastro 2025)`.)*
- **Rotação:** `youthPromoted = false`, não atingiu `Titular`, e (`totalMinutes >= 450` em 2026 OU `prevSeasonMinutes >= 700` em 2025).
- **Reserva / Base:** `youthPromoted = true` OU (`totalMinutes < 450` em 2026 E `prevSeasonMinutes < 700` em 2025).

### 3.4 Disponibilidade e Risco (Separado da Qualidade Técnica)
- Contrato (`availabilityStatus` + `contractUntil`): quando `contractUntil == null`, exibir `Contrato não informado`.
- DM (`injuryCountRecent`): `>= 2` alerta; `0` sem registro recente de DM.
- Contexto físico: sinalizar idade `>= 34` anos apenas como nota discreta de monitoramento de carga/reposição.

### 3.5 Confiabilidade dos Dados
- Cobertura de minutagem (`hasOfficialStats`) separada da cobertura técnica com amostra válida (`>= 450 min` + métricas preenchidas).
- Temporada explícita (`2026` + lastro `2025`), origem (`dataConfidence`) e lista explícita do que falta apurar.

---

## 4. Diagnóstico Final (Multi-Problema, Sem Nota Artificial)
- **`Carência quantitativa`:** `totalPlayers < 4` OU profissionais `< 3`. *(Sujeito à Decisão 1)*
- **`Carência qualitativa`:** `< 2` zagueiros com amostra válida (`>= 450 min` em 2026) entregam nível titular/regular sólido (ou média dos avaliáveis abaixo da referência).
- **`Carência de profundidade`:** `< 2` atletas como `Titular` OU `< 3` somando `Titular + Rotação` profissionais.
- **`Dados insuficientes`:** `>= 50%` sem pacote técnico válido (`null` ou `< 450 min`) OU `contractUntil = null` em todos os ativos. *(Fonte `NEWS_RUMOR` exibida como selo informativo, sem disparar `Dados insuficientes` sozinha.)*

---

## 5. Integração com Meta (`ClubNeed`) & Radar
- Pré-preencher `position = "ZAG"`, `priority` (`HIGH` se houver carência quantitativa ou de profundidade; `MEDIUM` caso contrário), `minMinutesPct` (`50` se faltar Titular, `35` se reposição), `maxAge` (`30` quando a média etária da zaga for `>= 30`, conforme decisão do usuário), `maxSalaryTier = clamp(1..5, club.budgetTier)` e `notes` automático.
- Se já existir `ClubNeed` para `ZAG`, abrir **Editar Meta de ZAG** sem duplicar.

---

## 6. Decisões Aprovadas pelo Usuário
1. **Contagem em `Carência quantitativa`:** contar profissionais cadastrados (`3 Pro + 1 Base`) e deixar a falta de ritmo para `Carência de profundidade`.
2. **`maxAge` sugerido na Meta quando média etária `>= 30`:** **`30 anos`** (mais opções prontas de Série B na janela).
3. **`NEWS_RUMOR` no alerta de `Dados insuficientes`:** exibir como selo informativo (`Imprensa`), disparando `Dados insuficientes` apenas quando faltar métrica técnica, minutagem ou contrato.
