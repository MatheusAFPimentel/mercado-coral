# SPEC-006 — Cards de Scouting Inteligentes, Métricas por Posição & Fit Explicável

**Status:** APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)  
**Responsável SDD:** Ênio (Tech Lead) | **UI/UX:** Frederico (`ui-visual-craft`)

---

## 1. Objetivo
Transformar os cards do **2. Radar de Mercado** de uma tabela genérica fria em **fichas executivas de decisão**:
1. **Narrativa concreta de scout:** substituir frases genéricas (`"alta minutagem · forte entrega"`) por leitura rica com os números reais da função + competição + impacto no Santa Cruz.
2. **Quadro central adaptado à posição:** eliminar `G/90: 0.00`, `A/90: 0.00` em goleiros/zagueiros e remover `Prateleira: Não divulgado` do quadro principal, exibindo **4 métricas-chave da posição** com mini-selos interpretativos (`Elite`, `Acima da média`, `Titular absoluto`, `Regular`, `Atenção`).
3. **FitScore explicável direto no card:** mostrar mini-barras compactas dos pilares ativos (`Ritmo`, `Em campo`, `Idade`, `+ ajuste de elenco`) e 1 linha direta explicando **o que puxou a nota para cima** ou **o que segurou a nota** (`fitHeadline`).

---

## 2. Escopo — Aldo (Backend Java)
- **`FitScoreCalculator.java` & `ScoreBreakdownDto.java`:**
  - Enriquecer `FitScoreInput` (ou passar contexto de `matchesPlayed`, `matchesStarted`, `goals`, `assists`, `competitionName`, `benchmarkPlayerName`, `deltaMinutesPct`) para gerar:
    1. `explanation` rica e concreta em português (1–2 frases curtas), adaptada por posição:
       - Ex. `GOL`: `"Titular em 38 jogos (3.448 min) na Série B com nota 7,05 e 2,9 defesas/90 min — entrega segurança imediata para o gol."`
       - Ex. `ZAG`/`VOL`: `"30 jogos (2.521 min) na Série B com nota 6,92, 68% de duelos ganhos e 89% de acerto de passe — perfil sólido para o setor."`
       - Ex. `MEI`/`LAT`/`PON`/`ATA`: citando `Nota`, `passes-chave/90`, `dribles/90`, `chutes no alvo/90`, `gols`/`assistências` e liga (`Série A` / `Série B` / `Série C 2025`).
    2. Novo campo `String fitHeadline` no `ScoreBreakdownDto`:
       - Se `totalScore >= 80`: `"Puxou para cima: <2 fatores concretos mais fortes>"` (ex.: `"Puxou para cima: titularidade máxima (100%) + nota 7,05 na função"` ou `"Puxou para cima: nível Série A + perfil jovem"`).
       - Se `totalScore < 80`: `"Segurou a nota: <fator limitante principal>"` (ex.: `"Segurou a nota: baixa minutagem (24%)"`, `"Segurou a nota: adaptação da Série C"`, `"Segurou a nota: produção mediana na função"`).
  - Validar `mvn test` 100% verde (zero regressões).

---

## 3. Escopo — Frederico (Frontend — Design Executivo em `ScoutingRadarPage.tsx` & `modernKpis.ts`)
- **Zero alteração em `backend-java/` ou `etl-python/`.**
- Ler `.agents/skills/ui-visual-craft/SKILL.md` e aplicar visual limpo, espaçado, de alto contraste e `tabular-nums`:
  1. **Tipos (`types/scout.ts`):** adicionar `fitHeadline?: string | null` em `ScoreBreakdown`.
  2. **Helper (`utils/modernKpis.ts`):** criar função `getPositionCardMetrics(player)` retornando exatamente **4 tiles adaptados à posição** (`label`, `value`, `subtext`, `tone: "emerald" | "slate" | "amber"`):
     - **GOL:** `Nota Média`, `Defesas / jogo`, `Titularidade` (`38/38 · 100%`), `Regularidade` (`99/100`)
     - **ZAG / VOL:** `Nota Média`, `Duelos Ganhos (%)`, `Desarmes + Intercep./90`, `Acerto de Passe (%)`
     - **LAT / MEI:** `Nota Média`, `Passes-Chave / 90`, `Participações em Gol (G+A)`, `Acerto de Passe (%)`
     - **PON:** `Nota Média`, `Dribles Certos / 90`, `Passes-Chave / 90`, `Gols + Assist.`
     - **ATA:** `Nota Média`, `Gols (total · /90)`, `Chutes no Alvo / 90`, `Duelos Ganhos (%)`
     - Nunca exibir `Prateleira: Não divulgado` dentro dos 4 tiles principais!
  3. **Novo Card Executivo (`ScoutingRadarPage.tsx`):**
     - **Topo:** Rank `#N`, Nome, Clube · Competição (`2026`/`2025`), Idade, Posição, Selo de Papel (`Chega para ser Titular`), `opportunityTag` (quando houver) e `Oficial`.
     - **Faixa de Leitura do Scout:** bloco suave com borda lateral destacando a `breakdown.explanation` concreta.
     - **Grade 2×2 ou 4 colunas dos 4 tiles da posição** (com `tabular-nums` + mini-tag interpretativa `Elite` / `Acima da média` / `Titular absoluto` / `Regular`).
     - **Painel Direito de FitScore Explicável:** badge `FIT 96.4` + **3 mini-barras compactas dos pilares ativos** (`Ritmo`, `Em campo`, `Idade` + chip de ajuste de elenco quando `!= 0`) + linha clara de `breakdown.fitHeadline` + botões `Comparar` e `Salvar`.
     - Manter alertas de risco em 1 linha discreta no rodapé do card quando existirem.
  4. Validar `npm run build` (`tsc -b && vite build`) com **0 erros**, WCAG 2.2 e responsividade mobile `390px` limpa.
