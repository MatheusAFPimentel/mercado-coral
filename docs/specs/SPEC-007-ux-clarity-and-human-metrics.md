# SPEC-007 — Clareza Global de UX, Métricas Humanas (`/ jogo`) & Tooltips Explicativos

**Status:** APROVADA PARA IMPLEMENTAÇÃO (FREDERICO)  
**Responsáveis:** Loraynne (Produto) + Ênio (Tech Lead) | **Eficiência:** Douglas (zero alteração de backend necessária)

---

## 1. Objetivo
Elevar o acabamento de UX e a clareza de informação em **todas as telas do ScoutCoral** (Raio-X, Radar, Comparativo/Dossiê e Shortlist), eliminando jargões soltos (`2.2/90` repetido) e tornando cada número imediatamente compreensível tanto para leigos quanto para um Diretor de Futebol.

---

## 2. Escopo — Frederico (`frontend/src/` apenas)
1. **Substituir `/90` por linguagem humana (`/ jogo`) + Tooltips explicativos (`utils/modernKpis.ts` + `components/UiPrimitives.tsx`):**
   - Remover qualquer repetição tipo `Ações Def. / 90` → `2.2/90`.
   - Adotar títulos curtos e limpos com valor formatado em `pt-BR` (ex.: **`Desarmes + Intercep.`** → **`2,2 / jogo`**, **`Passes-Chave`** → **`1,7 / jogo`**, **`Dribles Certos`** → **`1,7 / jogo`**, **`Chutes no Alvo`** → **`1,8 / jogo`**, **`Defesas`** → **`2,9 / jogo`**, **`Gols / jogo`**, **`Assist. / jogo`**, **`Cartões / jogo`**).
   - Adicionar `tooltip` explicativo (via atributo `title` + ícone discreto `?` acessível) em cada métrica dos cards do Radar, cabeçalhos do Elenco e KPIs do Dossiê explicando em 1 frase simples o que é (ex.: *"Média de desarmes e interceptações a cada 90 minutos em campo"*).
2. **Contraste impecável nas sub-abas e pílulas ativas (`SquadAnalysisPage.tsx`, `ScoutingRadarPage.tsx`, `ShortlistPage.tsx`):**
   - Garantir contraste WCAG 2.2 AA nítido em todas as abas/pílulas selecionadas (ex.: `bg-slate-900 text-white` ou `bg-red-600 text-white`, nunca texto escuro em fundo escuro).
3. **Polimento do Dossiê Comparativo (`PlayerComparePage.tsx`):**
   - Exibir a **Leitura do Scout** (`breakdown.explanation`) e o destaque **`fitHeadline`** (*"Puxou para cima: ..."* / *"Segurou a nota: ..."*) no topo do Dossiê (também no PDF impresso).
   - Usar os mesmos rótulos humanos (`/ jogo`, `Regularidade`) na tabela comparativa e no card de **KPIs Modernos na Função** (com tooltips explicativos).
4. **Raio-X do Elenco (`SquadAnalysisPage.tsx`) & Shortlist (`ShortlistPage.tsx`):**
   - Trocar cabeçalhos secos `G/90` e `A/90` por `Gols / jogo` e `Assist. / jogo` (com tooltip *"Média a cada 90 min jogados"*).
   - Garantir espaçamento limpo, `tabular-nums`, foco visível (`focus-visible`) e zero `dangerouslySetInnerHTML`.
5. **Validação:** `npm run build` (`tsc -b && vite build`) com **0 erros**.
