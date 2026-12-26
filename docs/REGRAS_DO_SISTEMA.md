# ScoutCoral — Regras de Negócio e Critérios do Sistema

> **Documento vivo de referência.** Consulte este arquivo antes de alterar cálculos, filtros, diagnósticos ou textos de regra para manter consistência e economizar tokens.

---

## 1. Posicionamento e Tom
- **Identidade:** *Raio-X Independente · Santa Cruz FC* — ferramenta aberta para consulta e criação de conteúdo da torcida, com dados públicos (`API-Football v3`, imprensa esportiva). Não é ferramenta oficial do clube.
- **Transparência:** Dados ausentes são exibidos como `—` (`UNAVAILABLE`), **nunca** convertidos em `0.00`.

---

## 2. Diagnóstico por Posição (Raio-X do Elenco — 7 Posições)

### 2.1 Metas e 4 KPIs por Posição (Sarrafo Série B)
| Posição | Ideal | Mín. Pro | Titulares Req. | Profundidade Mín. (Tit.+Rot.) | 4 KPIs (Corte **Sólido** / **Regular**) |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **GOL** | 3 | 2 | 1 | 2 | Nota Média (`6.90`/`6.50`), Defesas/90 (`3.20`/`2.20`), Gols Sofridos/90 (`<=0.90`/`<=1.25` *menor melhor*), Acerto Passe (`72%`/`62%`) |
| **ZAG** | 4 | 3 | 2 | 3 | Nota Média (`6.80`/`6.50`), Duelos (`60%`/`50%`), Des.+Interc./90 (`2.00`/`1.50`), Acerto Passe (`85%`/`78%`) |
| **LAT** | 4 | 3 | 2 | 2 | Nota Média (`6.85`/`6.50`), Des.+Interc./90 (`3.20`/`2.20`), Passes-Chave/90 (`1.10`/`0.60`), Duelos (`55%`/`48%`) |
| **VOL** | 4 | 3 | 1 | 3 | Nota Média (`6.90`/`6.55`), Duelos (`58%`/`50%`), Des.+Interc./90 (`3.50`/`2.40`), Acerto Passe (`85%`/`78%`) |
| **MEI** | 3 | 2 | 1 | 2 | Nota Média (`6.95`/`6.60`), Passes-Chave/90 (`1.80`/`1.00`), Acerto Passe (`82%`/`75%`), G+A/90 (`0.45`/`0.25`) |
| **PON** | 4 | 3 | 2 | 2 | Nota Média (`6.90`/`6.55`), Dribles/90 (`2.00`/`1.10`), Passes-Chave/90 (`1.30`/`0.70`), Chutes Alvo/90 (`0.90`/`0.50`) |
| **ATA** | 3 | 3 | 1 | 3 | Nota Média (`6.90`/`6.55`), Gols/90 (`0.40`/`0.22`), Chutes Alvo/90 (`1.00`/`0.60`), Duelos (`48%`/`40%`) |

### 2.2 Classificação Individual (`PlayerDiagnosisEvaluator`)
- **Amostra mínima 2026:** `450'` jogados (`>= 2` KPIs preenchidos para `hasValidTechnicalSample`). Abaixo de `450'`, os números são atenuados (`INSUFFICIENT_SAMPLE`).
- **Hierarquia:**
  - `Titular`: `>= 900'` e `>= 50%` dos minutos em 2026 + (`Nota >= Regular + 0.20` ou `>= 2` KPIs Sólido/Regular).
  - `Candidato a Titular (lastro 2025)`: amostra curta em 2026, mas `>= 1.800'` em 2025.
  - `Rotação`: `>= 450'` em 2026 ou `>= 700'` em 2025.
  - `Reserva / Base Sub-20`: abaixo dos cortes ou `youthPromoted = true`.
- **Alertas de Risco:** `Alerta médico >= 2` lesões recentes; `Atenção ao fôlego >= 34` anos.

### 2.3 Qualidade Esportiva & Lastro Multi-Temporada (`SectorNarrativeBuilder`)
- Um atleta comprova qualidade de nível Série B no setor se:
  1. Entregar em 2026 (`hasValidTechnicalSample`, `avgRating >= regularThreshold`, `>= 2` KPIs Sólido/Regular e `<= 1` Abaixo); **OU**
  2. Tiver **lastro multi-temporada comprovado** (`2022–2025`): `>= 2` temporadas anteriores com `>= 900'` e `avgRating >= piso Regular` da posição (ex.: goleiro ou jogador de linha que ficou fora de 2026 por lesão não gera falso alarme de *Carência qualitativa*).

---

## 3. Nota do Elenco (`SquadAnalysisService`)
- Média oficial `0–10` da API-Football **ponderada pelos minutos em 2026**, considerando **apenas atletas com amostra válida (`>= 450'`)** e `avgRating != null`.

---

## 4. Radar de Mercado (`FitScoreCalculator` & `ScoutingRecommendationService`)
- **Pesos dos perfis (somam `100%`, com redistribuição proporcional quando faltam contrato/salário):**
  - `BALANCED` (Equilibrado): Min `19%` · Prod `41%` · Idade `15%` · Disp `15%` · Orç `10%`
  - `WIN_NOW` (Titular Imediato): Min `22.5%` · Prod `48.75%` · Idade `3.75%` · Disp `15%` · Orç `10%`
  - `YOUTH_UPSIDE` (Sub-25): Min `16%` · Prod `36%` · Idade `28%` · Disp `10%` · Orç `10%`
  - `VALUE_MARKET`: Min `25%` · Prod `20%` · Idade `10%` · Disp `30%` · Orç `15%`
- **FitScore determinístico:** usa teto canônico `maxAge = 30` no cálculo (o slider de idade apenas filtra a lista, nunca altera o FitScore do atleta).
- **Lastro Multi-Temporada no Radar:** atletas com baixa minutagem/sem stats em 2026 mas com **`>= 2` temporadas recentes (`2022–2025`) com `>= 900'` e `avgRating >= 6.50`** recebem piso histórico de `0.55` nos pilares de minutagem/produção (evitando que bons jogadores lesionados ou reservas em 2026 sumam do Radar).
- **Ordenação (`RadarSortBy`):**
  - `FIT_SCORE` (padrão): Relevância (Série B → Série A → Série C → Estaduais/Sul-Americana, depois FitScore).
  - `FIT_SCORE_PURE`: FitScore numérico puro, sem peso de liga.
- **Realismo Financeiro (`~R$ 2M/mês`):** oculta perfis de Série A/alta folha fora da realidade do Santa Cruz quando o filtro está ativo.

---

## 5. Garantias de Integridade de Dados (ETL & Migrações)
- **Ratings `< 5.00`:** descartados como `NULL` (`V26` + ETL), pois representam bug de média com zeros da API-Football.
- **Jogos vs Minutos:** `matches_played >= CEIL(total_minutes / 90.0)` quando `total_minutes > matches_played * 130` e `matches_started <= matches_played` (`V28`).
- **Histórico 5 Temporadas (`player_career_seasons`, `V24`/`V25`/`V27`):** soma anual de todas as competições oficiais seniores (pode diferir do recorte de liga única do card principal).
