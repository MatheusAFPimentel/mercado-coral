# SPEC-001 — Simplificação de UX, Arquitetura de Navegação e Hierarquia Visual do Frontend

| Campo | Valor |
|---|---|
| **ID da Especificação** | `SPEC-001` |
| **Projeto** | ScoutCoral (MVP 2027) |
| **Autor / Aprovador** | Ênio (Tech Lead & Arquiteto de Software) |
| **Implementador Designado** | Frederico (Senior Frontend Engineer) |
| **Validação de Segurança** | Rildo (Security Engineer — requisitos incorporados na Seção 6) |
| **Homologação / QA** | Plinio (QA Engineer — critérios verificáveis na Seção 7) |
| **Data** | 2026-12-15 |
| **Status** | **APROVADA PARA IMPLEMENTAÇÃO (FREDERICO)** |

---

## 1. Contexto e Problema

Feedback direto do usuário após o Sprint 2:
> *"O frontend ainda está MUITO COMPLICADO de se encontrar."*

### Diagnóstico Técnico do Estado Atual
A análise de `frontend/src/App.tsx`, `SquadAnalysisPage.tsx`, `ScoutingRadarPage.tsx` e `PlayerComparePage.tsx` evidencia quatro causas raiz de sobrecarga cognitiva:

1. **Navegação sem senso de jornada (`App.tsx`):** A barra superior mistura branding, seletor de clube e 3 abas horizontais, além de abrigar toda a página de Shortlist inline (477 linhas no `App.tsx`). Ao abrir o Comparativo, o usuário perde referência clara de onde está na jornada.
2. **Rolagem vertical excessiva no Raio-X (`SquadAnalysisPage.tsx`):** Empilha simultaneamente 4 KPIs, CRUD completo de Carências Ativas, 7 cards de Diagnóstico Automático por Posição e a tabela inteira do elenco (629 linhas). O usuário precisa rolar demais e confunde "Carências Ativas" com "Diagnóstico por Setor".
3. **Saturação de filtros e badges no Radar (`ScoutingRadarPage.tsx`):** Exibe 4 cards de Perfil + 7 filtros abertos permanentemente antes do primeiro resultado. Cada card de atleta empilha até 8 badges na mesma linha (`#rank`, `SquadRoleBadge`, posição primária, secundária, pé, disponibilidade, pré-contrato, shortlist), dificultando a leitura rápida.
4. **Acoplamento de Shortlist no `App.tsx`:** A visualização da Shortlist não está isolada em um componente/página dedicada, aumentando a complexidade de `App.tsx`.

---

## 2. Objetivos e Escopo

### Objetivos
- Estabelecer uma **jornada guiada em 3 passos numerados** sempre visível e inequívoca.
- Eliminar rolagem infinita no Raio-X do Elenco por meio de **sub-abas internas**.
- Aplicar **divulgação progressiva** (progressive disclosure) nos filtros do Radar e **hierarquia limpa em 3 zonas** nos cards de atletas.
- Extrair a Shortlist para componente/página dedicada (`ShortlistPage.tsx`).
- Preservar 100% das funcionalidades entregues no Sprint 2 (incluindo Dossiê PDF, 4 perfis de FitScore, deltas, alertas de risco, CRUD de carências e Shortlist inline).

### Fora de Escopo (Restrição Rígida)
- **Zero alterações em `backend/`**, banco de dados ou contratos HTTP/JSON de `frontend/src/api/client.ts` e `frontend/src/types/scout.ts`.
- **Zero novas dependências NPM** (usar apenas React, Tailwind CSS e `lucide-react` já instalados).
- Não alterar a lógica de cálculo do FitScore nem criar endpoints novos.

---

## 3. Arquitetura de Componentes Alvo

```text
frontend/src/
├── App.tsx                       # Estado global mínimo (clube, aba, perfil, compareOrigin, toast, erro) + AppShell
├── components/
│   ├── AppShell.tsx              # NOVO: Sidebar fixa desktop (lg:w-64) + barra compacta mobile + breadcrumb
│   └── UiPrimitives.tsx          # Reaproveitar primitivos existentes (ajustes finos sem quebrar API)
├── pages/
│   ├── SquadAnalysisPage.tsx     # REFATORADA: 4 KPIs enxutos + 3 sub-abas internas
│   ├── ScoutingRadarPage.tsx     # REFATORADA: barra principal minimalista + drawer/collapse "Mais filtros (N)" + cards em 3 zonas
│   ├── PlayerComparePage.tsx     # REFINADA: layout limpo coerente com AppShell, breadcrumb e @media print intacto
│   └── ShortlistPage.tsx         # NOVO: extraído de App.tsx com filtros de status, troca inline e remoção segura
└── index.css                     # Garantir compatibilidade de @media print com o novo AppShell
```

---

## 4. Especificação Funcional e de UX por Módulo

### 4.1. App Shell e Navegação (`components/AppShell.tsx` + `App.tsx`)

#### Desktop (`lg` e acima — `>= 1024px`)
- **Sidebar fixa à esquerda (`lg:w-64`, `no-print`)** com fundo claro (`bg-white border-r border-slate-200`), contendo de cima para baixo:
  1. **Identidade:** Escudo vermelho `ScoutCoral` + selo `MVP 2027` + subtítulo discreto (`Pernambucano & Série B`).
  2. **Seletor de Clube-alvo (destacado):** Card/bloco dedicado logo abaixo da marca com label explícita `"Clube-alvo"`, `<select aria-label="Clube-alvo">` em largura total e indicação da prateleira orçamentária do clube selecionado (ex.: `Prateleira 2/5`), quando disponível.
  3. **Jornada em 3 passos numerados (`<nav aria-label="Navegação principal">`):**
     - `1. Raio-X do Elenco` — subtítulo curto: *"Onde estão os buracos"*
     - `2. Radar de Mercado` — subtítulo curto: *"Buscar reforços"*
     - `3. Shortlist` — subtítulo curto: *"Acompanhar alvos"* + contador numérico discreto (`shortlist.length`)
     - O passo ativo deve ter indicador visual inequívoco (ex.: fundo `bg-red-50`, borda/barra lateral `border-red-600`, texto `text-red-700`, número em círculo vermelho; inativos em `text-slate-700` com hover suave) e `aria-current="page"`.
- **Área de conteúdo principal (`<main>`):**
  - Largura confortável (`max-w-6xl mx-auto px-6 py-6`), com espaçamento lateral compensando a sidebar (`lg:pl-64` no wrapper externo, **zerado no `@media print`**).
  - **Breadcrumb claro no Comparativo:** Quando `activeTab === "compare"`, exibir no topo do conteúdo (com `no-print`) um breadcrumb clicável:
    - Se origem for Radar: `2. Radar de Mercado` `/` `Comparativo` (clicável para voltar ao Radar)
    - Se origem for Shortlist: `3. Shortlist` `/` `Comparativo` (clicável para voltar à Shortlist)

#### Mobile (`< 1024px`, validado em `390×844`)
- **Header compacto (`no-print`, sticky top, altura reduzida <= 15% da viewport):**
  - Linha 1: Marca `ScoutCoral` (compacta) à esquerda + `<select aria-label="Clube-alvo">` à direita.
  - Linha 2: Barra de navegação compacta em 3 colunas iguais com os 3 passos numerados:
    - `1. Elenco`
    - `2. Radar`
    - `3. Shortlist (N)`
  - Sem texto cortado e sem overflow horizontal.

#### Comportamento de Navegação
- Trocar o **Clube-alvo** limpa `confirmRemoveId`, recarrega contexto via `loadClubContext` (com `AbortController`) e retorna para `1. Raio-X do Elenco`.
- Toast discreto (`role="status"`, `aria-live="polite"`, `no-print`) preservado no canto inferior direito.
- Banner de erro global preservado no topo de `<main>`, mantendo distinção de `ApiError.isNetworkError`.

---

### 4.2. Passo 1 — Raio-X do Elenco (`pages/SquadAnalysisPage.tsx`)

#### Cabeçalho e KPIs Enxutos
- Título curto: `Raio-X do Elenco — {analysis.club.name}` + subtítulo breve.
- **4 KPIs enxutos** em grid responsivo (`grid-cols-2 lg:grid-cols-4`, padding compacto `p-4`):
  1. `Elenco Atual` (`analysis.squadSize`)
  2. `Idade Média` (`analysis.averageAge.toFixed(1)` anos ou `—`)
  3. `Contratos Vencendo` (`analysis.expiringContractsCount`, destaque âmbar)
  4. `Carências Críticas` (`highGaps`, destaque vermelho)

#### 3 Sub-abas Internas Limpas (sem rolagem infinita)
Logo abaixo dos 4 KPIs, exibir uma barra de sub-abas acessível (`role="tablist"`, cada botão com `role="tab"` e `aria-selected`):

1. **Sub-aba 1 (padrão): `Carências por Setor`**
   - Renderiza os **7 setores** (`analysis.positionGaps`) em grid limpo (`grid-cols-1 md:grid-cols-2 xl:grid-cols-3` ou `xl:grid-cols-4`).
   - Cada card de setor mostra: sigla + nome do setor, `PriorityBadge`, 3 números compactos (`Atletas`, `Confiáveis`, `Idade Méd.`), texto de diagnóstico curto e **1 botão claro `"Buscar reforço"`** (com destaque visual mais forte — ex.: `bg-red-600 text-white` — nos setores com `gapSeverity === "HIGH"`, e estilo neutro/secundário nos demais), disparando `onExplorePosition(gap.position)`.
2. **Sub-aba 2: `Elenco Atual ({analysis.squadSize})`**
   - Contém a busca rápida por nome (`<input type="search" aria-label="Buscar atleta no elenco por nome" maxLength={100} />` com botão limpar) e a tabela limpa do elenco atual.
   - Preserva estado vazio (elenco não importado) e estado sem resultados para a busca.
3. **Sub-aba 3: `Metas de Contratação ({analysis.configuredNeeds.length})`**
   - Contém o CRUD completo de `configuredNeeds` + botão primário `"+ Nova Carência"`.
   - Preserva formulário de criação/edição (com `maxLength={500}` em `notes` e validações de `min`/`max`), confirmação inline de exclusão (`Confirmar` / `Cancelar`) e botão `"Abrir no Radar"` em cada meta.

> **Regra de UX:** Ao trocar de clube (`key={analysis.club.id}`), a página reseta naturalmente para a sub-aba padrão `Carências por Setor`.

---

### 4.3. Passo 2 — Radar de Mercado (`pages/ScoutingRadarPage.tsx`)

#### Barra Principal Minimalista + Divulgação Progressiva
Substituir o bloco pesado de 11 controles sempre abertos por uma **barra principal limpa**:

1. **Linha 1 — Controles Essenciais:**
   - **Posição** (`<select aria-label="Posição buscada">`)
   - **Toggle `"Só Livres / Pré-Contrato"`** (`aria-pressed={preContractOnly}`)
   - **Botão `"Mais filtros (N)"`** (`aria-expanded={showAdvancedFilters}`), onde `N` é a contagem de filtros avançados ativos (diferentes do padrão neutro ou restritivos ativos: Pé dominante, Competição, Situação contratual, Teto salarial `< 5`, Idade máxima `< 36`, Minutagem mínima `> 0`). Se `N === 0`, exibir `"Mais filtros"`.
   - **Botão `"Limpar"`** (reseta todos os filtros e volta perfil para `BALANCED`).
2. **Linha 2 — 4 Perfis de Busca (compactos):**
   - Segmented control / 4 botões horizontais compactos (`Equilibrado`, `Impacto Imediato`, `Custo-Benefício`, `Jovem c/ Revenda`) com `aria-pressed={active}` e tooltip ou descrição curta de 1 linha (sem ocupar metade da tela).
3. **Painel Retrátil — Filtros Avançados (inicialmente fechado por padrão):**
   - Aberto ao clicar em `"Mais filtros (N)"`.
   - Contém:
     - `Pé Dominante` (`preferredFoot`)
     - `Competição` (`competitionName`)
     - `Teto Salarial (1–5)` (`maxSalaryTier`)
     - `Idade Máxima` (slider `21–36`)
     - `Minutagem Mínima` (slider `0–80%`, step `5`)
     - `Situação Contratual` (`availability`)
   - Preservar a sincronização automática inicial com `configuredNeeds` via `lastSyncKeyRef` e o cancelamento de requisições via `AbortController`.

#### Cards de Atletas Limpos e Escaneáveis (Hierarquia em 3 Zonas)
Eliminar a poluição de 8 badges na mesma linha. Cada card deve ser organizado em **3 zonas claras**:

- **Zona 1 — Identidade + Selo de Papel (esquerda):**
  - Ranking `#N` + **Nome do atleta** + **`SquadRoleBadge`** (selo principal de papel: Titular / Disputa / Composição).
  - Linha secundária limpa (texto corrido com separadores `·`, sem virar badge): `{primaryPosition}` (ou `{primaryPosition} → atua como {secondaryPosition}` quando `matchedViaSecondary`), `{currentClubName}`, `{competitionName}`, `{age} anos`, pé dominante (texto curto), situação contratual / pré-contrato (no máximo 1 selo discreto se `FREE_AGENT` ou `preContractEligible`, evitando empilhar `AvailabilityBadge` + `PreContractBadge` + `FootBadge` + `secondaryPosition`).
  - Se já estiver na shortlist, exibir 1 indicador discreto (`ShortlistBadge`).
  - **Resumo técnico** em 1 linha (`player.breakdown.explanation`).
  - **Alertas de risco (quando existirem):** consolidados em **1 linha discreta** com ícone `AlertTriangle` em tom âmbar (ex.: separando múltiplos alertas por ` · ` em uma faixa compacta, sem multiplicar chips coloridos).

- **Zona 2 — Números-chave + Delta vs. Titular (centro):**
  - Bloco compacto com 4–5 números essenciais em `tabular-nums`: `Minutagem` (`MinutesBar`), `Jogos / Min`, `G/90`, `A/90`, `Prateleira` (`SalaryTierPips`).
  - Logo abaixo (quando `benchmarkPlayerName` ou `deltaAge !== null`), linha compacta `"vs. {benchmarkPlayerName || 'média do setor'}:"` com os `DeltaPill` de minutagem, idade e produção.

- **Zona 3 — FitScore + 2 Botões de Ação (direita):**
  - `FitScoreBadge` em destaque.
  - 2 botões claros e diretos:
    1. **`Comparar`** (primário, `onComparePlayer(player.playerId)`)
    2. **`Salvar`** ou **`Na Shortlist` / `Atualizar`** (secundário, `handleSaveShortlist(player)`)

---

### 4.4. Comparativo + Dossiê PDF (`pages/PlayerComparePage.tsx`)

- Manter **100% das funcionalidades do Sprint 2**:
  - Header exclusivo de impressão (`print-only`) com nome do clube, perfil e data.
  - Seletor de Perfil no topo (`no-print`) que **preserva o rascunho de parecer e status** (`hydratedTargetRef`).
  - Botão `"Exportar Dossiê (PDF)"` (`window.print()`).
  - Card do candidato com `FitScoreBadge`, resumo técnico, ajuste de encaixe (`squadFitAdjustment`) e as **5 barras proporcionais (`ScoreBarRow`)**.
  - Limpar excesso de badges no cabeçalho do candidato seguindo a mesma disciplina do Radar (manter `SquadRoleBadge`, posição e 1 selo contratual relevante; demais dados como pé/altura/clube/idade em linha de metadados legível).
  - Card de **Alertas de Risco para a Diretoria**.
  - Tabela **Comparativo Direto** com `DeltaPill` na linha do alvo vs. titular de referência (`TITULAR REF.`).
  - Painel de decisão (`Status na Shortlist`, `Parecer / Notas do Analista` com `maxLength={500}` e botão `Salvar Parecer`) + resumo `print-only`.
- **Melhoria técnica recomendada:** Substituir o padrão `let active = true` na chamada `scoutApi.comparePlayer` apenas se o método já aceitar `AbortSignal`, ou manter `let active = true` sem alterar `api/client.ts` (respeitando a restrição de não alterar contratos de API).
- **Breadcrumb:** Como o `AppShell` exibe o breadcrumb no topo quando `activeTab === "compare"`, evitar duplicar dois botões grandes de "Voltar" redundantes (manter um único retorno claro e visível).

---

### 4.5. Passo 3 — Shortlist (`pages/ShortlistPage.tsx`)

- Extrair toda a UI e estado local de filtro/confirmação de remoção da Shortlist que hoje estão em `App.tsx` (linhas 315–459) para `frontend/src/pages/ShortlistPage.tsx`.
- **Props esperadas:**
  - `clubName: string`
  - `items: ShortlistItem[]`
  - `updatingId: number | null`
  - `onStatusChange: (item: ShortlistItem, nextStatus: ShortlistStatus) => Promise<void>`
  - `onRemove: (item: ShortlistItem) => Promise<void>`
  - `onComparePlayer: (playerId: number) => void`
  - `onGoToRadar: () => void` (para CTA no estado vazio)
- **Funcionalidades:**
  - Cabeçalho limpo com título `Shortlist de Mercado — {clubName}` e pills de filtro por status (`Todos`, `Sugerido`, `Observando`, `Contato`, `Descartado`) com contadores ou destaque claro do filtro ativo.
  - Tabela limpa com `Atleta`, `Posição`, `FitScore` (`tabular-nums`), `Status` (troca inline via `<select aria-label="Status de {playerName}">`), `Parecer` e `Ações` (`Comparar` + remoção segura em 2 passos `Confirmar` / `Cancelar`).
  - Estado vazio amigável com botão de ação direta `"Ir para o Radar de Mercado"`.

---

## 5. Requisitos de Qualidade, Acessibilidade (WCAG 2.2) e Impressão

1. **Acessibilidade (WCAG 2.2 AA):**
   - Todos os elementos interativos (botões, links, selects, inputs, tabs) devem ter foco visível de teclado (`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600` ou anel equivalente).
   - Labels explícitas ou `aria-label` em todos os inputs/selects (`Clube-alvo`, `Posição buscada`, busca por nome, status inline).
   - Semântica correta: `<aside>`, `<nav aria-label="...">`, `<main>`, `role="tablist"` / `role="tab"` / `aria-selected` nas sub-abas do Raio-X, `aria-expanded` em `"Mais filtros"`, `aria-pressed` nos toggles e perfis, `aria-current="page"` no passo ativo.
   - Contraste mínimo 4.5:1 para textos normais e 3:1 para textos grandes/componentes de UI (evitar textos cinza muito claros como `text-slate-400` para informações importantes).
2. **Impressão (`@media print`):**
   - Sidebar desktop, header mobile, breadcrumbs, botões de ação e toasts devem possuir a classe `no-print`.
   - No `@media print` em `index.css`, garantir que qualquer container com `lg:pl-64` tenha `padding-left: 0 !important` (ou usar classe utilitária `print:pl-0`) para que o Dossiê PDF ocupe 100% da largura A4 sem margem fantasma à esquerda.
3. **Sem Regressões de Build:**
   - `npm run build` (TypeScript + Vite) deve passar com **zero erros** e sem warnings de variáveis não utilizadas.

---

## 6. Requisitos de Segurança (Alinhamento Rildo — Security by Design)

1. **Zero alterações em backend ou contratos de API:** Não modificar arquivos em `backend/`, nem alterar assinaturas ou endpoints em `frontend/src/api/client.ts` / `frontend/src/types/scout.ts`.
2. **Prevenção contra XSS:** Proibido usar `dangerouslySetInnerHTML`, `innerHTML` ou injeção de HTML bruto. Todo dado vindo da API (`name`, `notes`, `analystNotes`, `explanation`, `riskAlerts`) deve ser renderizado exclusivamente como texto JSX escapado pelo React.
3. **Validação e limites de entrada no cliente:**
   - Preservar `maxLength={500}` nos campos de observações/parecer (`SquadAnalysisPage` e `PlayerComparePage`).
   - Adicionar `maxLength={100}` no campo de busca de atletas no elenco (`SquadAnalysisPage`).
   - Preservar limites `min`/`max` nos inputs numéricos do CRUD de carências.
4. **Resiliência de rede e condições de corrida:**
   - Preservar `AbortController` em `App.tsx` (`loadClubContext`) e `ScoutingRadarPage.tsx` (`getRecommendations`), evitando atualização de estado após desmontagem ou respostas fora de ordem.
   - Preservar tratamento de `ApiError` (incluindo `isNetworkError`), nunca expondo stack traces ou detalhes internos na UI.
5. **Ações destrutivas seguras:**
   - Exclusão de carência (`SquadAnalysisPage`) e remoção de item da shortlist (`ShortlistPage`) devem manter confirmação explícita em 2 etapas (`Confirmar` / `Cancelar`), com estado `disabled` enquanto a requisição estiver em andamento.

---

## 7. Critérios de Aceite (Verificáveis pelo Plinio — QA)

### Desktop (`1280×800`)
- [ ] **CA-01 (App Shell Desktop):** Sidebar fixa à esquerda (`lg:w-64`) exibe marca, seletor de **Clube-alvo** destacado e os **3 passos numerados** (`1. Raio-X do Elenco`, `2. Radar de Mercado`, `3. Shortlist (N)`), sem overflow horizontal.
- [ ] **CA-02 (Raio-X em 3 Sub-abas):** Ao abrir o app, `1. Raio-X do Elenco` exibe 4 KPIs enxutos e 3 sub-abas (`Carências por Setor`, `Elenco Atual (N)`, `Metas de Contratação (N)`). A página não exige rolagem infinita para alternar entre diagnóstico, elenco e CRUD de carências.
- [ ] **CA-03 (Fluxo Setor → Radar):** Clicar em `"Buscar reforço"` em um setor crítico (ex.: `LAT`) abre o passo `2. Radar de Mercado` já filtrado naquela posição.
- [ ] **CA-04 (Radar Progressivo):** A barra principal mostra apenas Posição, 4 Perfis de Busca, toggle `"Só Livres / Pré-Contrato"`, botão `"Mais filtros (N)"` e `"Limpar"`. Os filtros avançados iniciam recolhidos e abrem/fecham ao clicar em `"Mais filtros"`, atualizando o contador `(N)` corretamente.
- [ ] **CA-05 (Cards do Radar em 3 Zonas):** Cada card apresenta hierarquia clara (Identidade + Selo de Papel | Números-chave + Delta vs. Titular | FitScore + botões `Comparar` e `Salvar`), sem poluição de 8 badges na mesma linha e com alertas de risco condensados em 1 linha discreta quando existirem.
- [ ] **CA-06 (Comparativo + Breadcrumb + Rascunho):** Clicar em `Comparar` exibe breadcrumb claro (`2. Radar de Mercado / Comparativo` ou `3. Shortlist / Comparativo`). Trocar o Perfil no Comparativo recalcula o FitScore mantendo o texto digitado no campo de parecer.
- [ ] **CA-07 (Dossiê PDF / `@media print`):** Em modo de impressão (`media: print`), a sidebar, header mobile, breadcrumbs e controles de tela desaparecem (`no-print`), o cabeçalho executivo e resumo do parecer aparecem (`print-only`), e o conteúdo ocupa 100% da largura A4 sem margem fantasma à esquerda.
- [ ] **CA-08 (Shortlist Dedicada):** O passo `3. Shortlist` filtra por status, permite alterar status inline com feedback toast, abre o Comparativo com breadcrumb de origem `3. Shortlist` e remove itens apenas após confirmação em 2 passos.

### Mobile (`390×844`)
- [ ] **CA-09 (App Shell Mobile):** Sidebar oculta; header compacto sticky exibe marca + seletor de Clube-alvo + 3 passos numerados (`1. Elenco`, `2. Radar`, `3. Shortlist (N)`) sem cortar texto e sem scroll horizontal (`scrollWidth <= clientWidth`).
- [ ] **CA-10 (Usabilidade Mobile):** As 3 sub-abas do Raio-X, os filtros recolhíveis do Radar, os cards em 3 zonas e a tabela da Shortlist/Comparativo funcionam sem quebra de layout em `390×844`.

### Qualidade Técnica & Segurança
- [ ] **CA-11 (Build & Console):** `npm run build` conclui sem erros TypeScript/Vite; zero erros no console do navegador durante toda a jornada.
- [ ] **CA-12 (Segurança & Acessibilidade):** Zero `dangerouslySetInnerHTML`, `maxLength` preservados, `AbortController` preservado, foco visível de teclado em botões/tabs/selects.

---

## 8. Decisão de Governança

A especificação `SPEC-001` está **APROVADA PARA IMPLEMENTAÇÃO** pelo agente **Frederico (Senior Frontend Engineer)**.
Nenhuma alteração fora do escopo definido nas Seções 2–6 está autorizada sem aditivo formal desta SPEC.
Após a implementação, a entrega passará por:
1. Revisão técnica de código (Ênio)
2. Verificação de segurança (Rildo)
3. Validação funcional e visual desktop/mobile (Plinio)
