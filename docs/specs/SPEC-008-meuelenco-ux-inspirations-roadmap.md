# SPEC-008 (Proposta) — Referências de UX Inspiradas no MeuElencoFC para o ScoutCoral

**Status:** APROVADA PARA IMPLEMENTAÇÃO — BLOCOS 1 E 2 (ALDO + FREDERICO)  
**Referência analisada:** `https://meuelencofc.com.br/`  
**Diretriz:** Trazer a clareza visual, o poder de decisão e o "brilho nos olhos" sem copiar a estética gamificada/jornal de torcedor — mantendo o **ScoutCoral com identidade executiva limpa (Coral/Preto/Slate)** pronta para a diretoria do Santa Cruz.

---

## 1. O que NÃO copiar do MeuElencoFC
- Metáforas de torcida/entretenimento (`"A barca"`, `"Jornal do Corneteiro"`, folha de contrato torta, papel envelhecido).
- Cards de anúncio/afiliado no meio das listas.
- Tour obrigatório de 3 etapas travando a entrada do usuário recorrente.

---

## 2. As 4 Evoluções de Maior Impacto para o ScoutCoral

### Proposta A — Campinho Tático + Matriz de Profundidade no Raio-X (`1. Raio-X do Elenco`)
- **Inspiração:** Visão `Campo` + painel lateral de bolinhas com `"Mínimo recomendado"` por posição.
- **No ScoutCoral:** Nova sub-aba **`Campinho & Profundidade`** no Raio-X mostrando:
  - Campinho limpo (4-3-3 / 4-2-3-1) com os **18 atletas reais do Santa Cruz 2027** distribuídos nos setores;
  - Ao lado, **Matriz de Profundidade por Posição** (`GOL 3/3 ●●●`, `ZAG 3/4 ●●●○`, `VOL 1/3 ●○○`, `MEI 1/3 ●○○`) destacando na hora onde faltam peças e clicando direto para abrir o Radar naquela posição.
- **Esforço:** Baixo/Médio (100% Frontend sobre os dados reais que já temos).

### Proposta B — Modo Gráfico de Quadrantes no Radar (`2. Radar de Mercado`)
- **Inspiração:** Scatter plot interativo com quadrantes nomeados (`ACHADO`, `APOSTA`, `EVITAR`) e perguntas reais de futebol.
- **No ScoutCoral:** Toggle **`Lista | Gráfico`** no topo do Radar (SVG puro leve, sem libs pesadas), com **3 lentes executivas** sobre os nossos **1.180 atletas reais**:
  1. **"Joga sempre e joga bem"** (`Minutagem %` × `Nota Média` → quadrante ouro **`TITULAR PRONTO`**).
  2. **"Jovem e já pronto"** (`Idade` × `FitScore` → quadrante ouro **`JOIA SUB-24`**).
  3. **"Oportunidade Série A"** (`Minutagem na Série A` × `Nota Média` → quadrante ouro **`EMPRÉSTIMO DE ELITE`**).
- Clicar em qualquer ponto do gráfico abre um preview rápido com botão **`Abrir Dossiê`**.
- **Esforço:** Médio (100% Frontend sobre o JSON atual do Radar).

### Proposta C — Pílulas de Intenção com Contagem Real no Radar (`2. Radar de Mercado`)
- **Inspiração:** Atalhos curados com contadores (`Joias`, `Posições que faltam`, `Joga sempre`).
- **No ScoutCoral:** Transformar os filtros rápidos do Radar em **pílulas de intenção clicáveis** com contagem ao vivo (`Posições carentes do Santa`, `Joias Sub-23`, `Empréstimo Série A`, `Titulares absolutos ≥ 75%`, `Destaques Série C 2025`).
- **Esforço:** Baixo (Backend retorna contadores rápidos + Frontend renderiza pílulas).

### Proposta D — Percentis Reais da Liga + Arquétipo Tático no Dossiê (`Comparativo & Dossiê`)
- **Inspiração:** `Relatório do olheiro` com frases de percentil (`"entre os top 10% da posição"`) e barras de perfil (`Construtor` vs. `Marcador`).
- **No ScoutCoral:** Calcular no backend **percentis reais** de cada atleta dentro da sua posição nos 755 atletas da Série B 2026 (ex.: *"68% de duelos ganhos — Top 12% entre zagueiros da Série B"*) + 2 barras de perfil tático da posição (`Construtor` vs. `Marcador` em VOL/MEI; `Finalizador` vs. `Criador` em PON/ATA).
- **Esforço:** Médio (Backend calcula percentis reais em memória sobre a base da posição + Frontend exibe no Dossiê/PDF).

---

## 3. Ordem Recomendada (2 Blocos Enxutos para Amanhã)
- **Bloco 1 (Impacto Visual Imediato — só Frontend):** **Proposta A** (Campinho + Matriz de Profundidade) + **Proposta B** (Modo Gráfico de Quadrantes no Radar).
- **Bloco 2 (Inteligência de Scouting — Backend + Frontend):** **Proposta D** (Percentis reais da Série B + Arquétipo Tático no Dossiê) + **Proposta C** (Pílulas de intenção com contadores).
