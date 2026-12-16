# SPEC-014 — Sprint 12: Polígono de Radar SVG (0–99), Drawer Quick View e Simulador de Saídas no Campinho

**Status:** APROVADA (Ênio — Tech Lead)  
**Data:** 2026-12-16  
**Escopo:** 100% Frontend (`frontend/`) consumindo os endpoints reais existentes (`/compare`, `/compare-head-to-head`, `/squad-analysis`) — zero risco de regressão no Backend.

---

## 1. Objetivo de Negócio
Elevar a leitura visual do ScoutCoral ao padrão das plataformas profissionais (*SciSports / StatsBomb / Wyscout*) mantendo o foco estrito em **scouting & recrutamento** (sem gestão administrativa de RH/folha):
1. Entender o perfil completo de um atleta em 3 segundos via **Polígono / Gráfico de Radar SVG (0–99)**.
2. Inspecionar atletas do Radar sem perder o scroll da lista via **Drawer lateral (*Quick View*)**.
3. Simular cenários de **saídas** no Campinho de Scouting para enxergar na hora quais lacunas se abrem no mercado.

---

## 2. Requisitos Técnicos — Frontend (Frederico)

### 2.1. Componente `RadarPolygonChart.tsx` (SVG Puro, 0–99)
- Criar `frontend/src/components/RadarPolygonChart.tsx` em **SVG puro** (zero novas libs npm).
- Recebe `series: Array<{ label: string; color: string; fillColor: string; metrics: MetricPercentile[] }>` (suporta 1 série no Dossiê/Quick View e 2 séries sobrepostas no Comparador 3 Vias `A × B`).
- Desenha grade poligonal concêntrica (`25`, `50` pontilhada = média Série B, `75`, `100`), eixos radiais com rótulos legíveis (`Nota`, `Duelos`, `Ações Def.`, `Passe`, `Passes-Chave`, `Dribles`, `Gols/90`, etc. — encurtados se necessário para nunca cortar), vértices com pontos e legenda limpa com os nomes dos atletas.
- Acessível (`role="img"`, `aria-label` descritivo) e fallback gracioso se `< 3` métricas com percentil estiverem disponíveis.
- Integrar em:
  - **`PlayerComparePage.tsx`:** dentro da seção *KPIs Modernos na Função*, lado a lado com as barras de percentil (também preservando boa aparência no `@media print`).
  - **`HeadToHeadComparePage.tsx`:** bloco visual acima da tabela comparativa com os **2 polígonos sobrepostos** (Finalista A em vermelho `#dc2626` + Finalista B em azul `#2563eb`).

### 2.2. Drawer Lateral *Quick View* (`PlayerQuickViewDrawer.tsx` + `ScoutingRadarPage.tsx`)
- Criar `frontend/src/components/PlayerQuickViewDrawer.tsx` (slide-over à direita com backdrop sutil, fechamento por `Esc`, botão `X` e clique fora).
- No card do Radar (`ScoutingRadarPage.tsx`), adicionar ação **`Resumo rápido`** (e tornar o nome do atleta clicável para abrir o Quick View) sem perder a posição do scroll nem os itens carregados pela paginação.
- Ao abrir, exibe imediatamente os dados do `RecommendedPlayer` (FitScore, motivo do Fit, pontos fortes/alertas, KPIs do card) e busca em background `scoutApi.comparePlayer(playerId, clubId, profile, evaluatedPosition)` para renderizar o **Polígono SVG (0–99)** + referência do titular do Santa Cruz!
- Rodapé fixo do Drawer com ações diretas: **`Abrir Dossiê Completo`**, **`Salvar na Shortlist`** e **`Selecionar para Comparar A × B`**.

### 2.3. Simulador de Saídas no Campinho (`SquadPitchView.tsx`)
- No modo **`Simular Reforços`** dentro de `SquadPitchView.tsx`, permitir clicar em um chip **`Simular saída`** nos jogadores atuais do Santa Cruz (no próprio card do campinho ou na lista de titulares/reservas do setor).
- Estado 100% local de simulação (`simulatedDepartures: Set<number>`):
  - Remove temporariamente o atleta simulado do setor no Campinho (promovendo automaticamente o próximo reserva da posição, ou abrindo um slot `+ Buscar no Radar` se não houver substituto).
  - Recalcula ao vivo a **Matriz de Profundidade** ao lado (ex.: *"Simulando 1 saída: ZAG cai de 3/4 para 2/4 — Faltam 2 peças"*).
  - Exibe barra compacta de resumo quando houver saídas/reforços simulados com botão **`Limpar simulação`**.

### 2.4. Validação
- `npm run build` (`tsc -b && vite build`) com **0 erros**.
