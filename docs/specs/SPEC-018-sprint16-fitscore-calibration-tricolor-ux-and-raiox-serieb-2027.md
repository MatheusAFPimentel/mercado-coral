# SPEC-018 — Sprint 16: Calibração Profissional do FitScore, Redesign Tricolor Coral & Raio-X 2.0 (Foco Série B 2027)

**Status:** APROVADA (Ênio — Tech Lead + Clara — UX Sênior + Loraynne — PM)  
**Data:** 2026-12-17  
**Escopo:** `backend-java/` + `frontend/` (zero novas migrações SQL)

---

## 1. Bloco A — Calibração Profissional do FitScore (Backend — Aldo)
Baseado nos modelos profissionais (*SciSports*, *Driblab*, *CIES*): desempenho em campo passa a ser o motor principal, e minutagem acima de 70% é suavizada para não distorcer a comparação entre dois titulares consolidados.

- **`ScoutingProfile.java`** (ajustar pesos base mantendo soma `= 100` e redistribuição proporcional quando orçamento/contrato forem `NULL`):
  - **`BALANCED` (`Equilibrado`):** `minutes=19.0, production=41.0, age=15.0, availability=15.0, budget=10.0` → quando sem salário/contrato (soma campo `75`): **`54,7%` Em campo · `25,3%` Minutagem · `20,0%` Idade** (`~55 / 25 / 20`).
  - **`WIN_NOW` (`Titular Imediato`):** `minutes=22.5, production=48.75, age=3.75, availability=15.0, budget=10.0` → quando sem salário/contrato (soma campo `75`): **`65,0%` Em campo · `30,0%` Minutagem · `5,0%` Idade**.
  - **`YOUTH_UPSIDE` (`Revenda / Juventude`):** `minutes=16.0, production=36.0, age=28.0, availability=10.0, budget=10.0` → quando sem salário/contrato (soma campo `80`): **`45,0%` Em campo · `20,0%` Minutagem · `35,0%` Idade**.
- **`FitScoreCalculator.java` (`scoreMinutesRatio`):**
  - Para ligas do mesmo nível ou abaixo (`!fromHigherTier`), suavizar o topo da curva de minutagem acima de `70%`:
    - `minutesPct >= 70.0`: `0.90 + ((Math.min(100.0, minutesPct) - 70.0) / 30.0) * 0.10` (ou seja, `70%` já entrega `0.90`, `85%` entrega `0.95`, `100%` entrega `1.00` — titulares consolidados passam a ser decididos pela qualidade em campo!).
    - `minutesPct < 70.0`: curva linear proporcional até `0.90` em `70%`.

---

## 2. Bloco B — Raio-X do Elenco 2.0 (Foco Principal: Série B 2027 + Lente Pernambucano 2027) (Backend — Aldo)
- **`SquadAnalysisService.java`:**
  1. **Régua correta para setores de 2 titulares (`ZAG`, `LAT`, `PON`):**
     - `ZAG` / `LAT` / `PON` exigem **2 titulares confiáveis** para não ficarem em `HIGH`, e **`>= 3` confiáveis** (2 titulares + 1 reserva pronto) para `LOW` (Equilibrado) na **Série B 2027**!
     - `GOL`, `VOL`, `MEI`, `ATA` exigem **`>= 1` confiável** para sair de `HIGH` e **`>= 2` confiáveis** para `LOW` (Equilibrado).
  2. **Base Sub-20 tratada honestamente (`youthPromoted`):**
     - Na contagem da **Série B 2027**, atletas `youthPromoted == true` sem minutagem profissional contam na profundidade total (como desenvolvimento/rotação), mas **não** contam como `reliableStarter` nem mascaram carência de titular de Série B.
  3. **Nota Média ponderada por minutos (`squadAverageRating`):**
     - Ponderar `avgRating` pelos `totalMinutes` reais de cada jogador com nota (quem jogou 2.500 min pesa mais do que quem jogou 180 min).
  4. **Novos campos em `SquadAnalysisResponse.java` (ao final, retrocompatíveis):**
     - `int readyXiCount` (quantos slots do XI titular têm jogador profissional com ritmo recente e sem alerta severo de DM `injuryCountRecent < 3`, de `0` a `11`).
     - `int youthCount` (contagem de `youthPromoted == true`, hoje `6`).
     - `int medicalAlertCount` (quantos atletas do elenco atual têm `injuryCountRecent >= 2`).
- Atualizar testes unitários e de integração (`FitScoreCalculatorTest`, `ScoutingApiIntegrationTest`) e confirmar **`mvn test` 100% verde**.

---

## 3. Bloco C — Redesign Visual Tricolor Coral & Raio-X 2.0 (Frontend — Frederico + Direção Clara)

### 3.1. Identidade Visual Tricolor Coral (`index.html`, `index.css`, `AppShell.tsx`)
- Carregar fontes Google Fonts limpas em `index.html`: **`Barlow Condensed` (600, 700)** para display/KPIs/FitScore e **`Plus Jakarta Sans` (400, 500, 600, 700)** para UI.
- Em `index.css`: definir classe `.font-display` (`Barlow Condensed`) e fundo off-white limpo `#F7F7F8`.
- **Regra de Ouro Estatutária do Santa Cruz FC:** Preto Profundo (`#0B0D10`) e Vermelho Coral (`#D91E2A`) **NUNCA** se encostam diretamente — o **Branco (`#FFFFFF`)** sempre separa os dois!
- **`AppShell.tsx`:**
  - Sidebar institucional escura (`#0B0D10`) com **filete vertical/topo tricolor (`Preto | Branco | Vermelho Coral`)** e monograma limpo **`SC`** (substituindo o `<Shield />` genérico).
  - **Remover o banner fixo *"Building in Public · Nenhuma métrica é inventada"* do topo** de todas as telas (mover nota discreta de 1 linha para o rodapé da sidebar/página).

### 3.2. Raio-X do Elenco 2.0 (`SquadAnalysisPage.tsx` + `SquadPitchView.tsx`)
- **Seletor de Lente no topo do Raio-X:** **`Série B 2027 (Foco Principal)`** (padrão ativo!) | **`Pernambucano 2027 (Turno Frevo)`** (lente secundária que mostra como o elenco atual segura o estadual de 02/01 a 13/03 com rotação da Base Sub-20 contra times do interior vs clássicos contra Sport/Náutico/Retrô).
- **KPIs limpos em `Barlow Condensed`:** `XI Pronto (X/11)`, `Carências Críticas` (clicável para abrir Carências), `Elenco (18 Pro · 6 Base)` e `Nota Média (ponderada)` + alerta discreto se houver atletas com **DM (`V18`)**.
- **Tabs underline limpas** com indicador Vermelho Coral no lugar dos 4 botões pesados de sub-aba; bloco *"Como o Raio-X classifica"* recolhido em tooltip/popover `?`.
- **Selo de Risco DM (`MedicalRiskBadge`)** visível no Campinho e na tabela `Elenco Atual` para atletas do Santa Cruz com `injuryCountRecent >= 2`, e rótulo **`Base Sub-20 (rotação)`** em vez de `"sem stats 2026"` nos 6 promovidos.

### 3.3. Dieta de Badges & Clareza no Radar (`ScoutingRadarPage.tsx` + `scout.ts`)
- Renomear `YOUTH_UPSIDE` para **`Revenda / Juventude`** e exibir rótulo claro **`Pesos do FitScore`** com os percentuais reais (`55% Em campo · 25% Minutagem · 20% Idade` no Equilibrado; `65% / 30% / 5%` no Titular Imediato; `45% / 20% / 35%` no Revenda/Juventude).
- **Dieta de badges nos cards do Radar:** manter no máximo **2–3 badges** no título do card (`Chega p/ Titular`/`Disputa` + 1 tag de divisão/contexto + alerta crítico se `DM` ou `Recém-contratado`); remover `<DataSourceLegend />` pesando no topo e remover referência a `python -m scout_etl.main` do empty state.
- **Validação:** `npm run build` (`tsc -b && vite build`) com **0 erros**.
