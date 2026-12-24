# SPEC-022 — Redesign UX/UI (Padrão FotMob/Sofascore/Wyscout) & Novos Filtros do Radar

- **Status:** APROVADA (Ênio — Tech Lead & SDD | Clara — UX/UI | Loraynne — PM)
- **Sprint:** 17.7 (Pré-Go-Live)
- **Objetivo:** Eliminar poluição visual, textos técnicos redundantes e excesso de caixas/bordas em todo o site (Blocos A e B), e entregar uma barra de busca e filtros profissionais no Radar de Mercado com **busca por nome em destaque**, **filtro por Clube Atual**, **ordenação direta**, **faixas etárias rápidas (`Sub-23 | 24–28 | 29+`)** e **filtro de DM (`Sem alerta de DM`)**.

---

## 1. Backend — Novos Filtros no Radar (`ScoutingController.java` + `ScoutingRecommendationService.java` + `ScoutingRecommendationResponse.java`)

### 1.1. Novos parâmetros opcionais em `GET /api/v1/scouting/recommendations`
- `currentClubName` (`String`, `@Size(max = 100)`, `required = false`): filtra atletas cujo clube atual do stint corresponda ao nome exato (case-insensitive, trim).
- `minAge` (`Integer`, `@Min(16) @Max(45)`, `required = false`): idade mínima do atleta (viabiliza `24–28` e `29+`).
- `healthyOnly` (`Boolean`, `required = false`, default `false`): quando `true`, oculta atletas com alerta médico (`injuryCountRecent >= 2`).

### 1.2. Lista dinâmica de clubes disponíveis (`availableClubs`)
- Adicionar `List<String> availableClubs` ao `ScoutingRecommendationResponse` (lista ordenada alfabeticamente, sem duplicatas, dos clubes presentes no `marketScope` atual *antes* de aplicar o filtro `currentClubName`, permitindo trocar de clube livremente no dropdown).

---

## 2. Frontend — Bloco A: Novo Radar de Mercado (Padrão Wyscout + Sofascore + Linear)

### 2.1. Toolbar Protagonista e Limpa (`ScoutingRadarPage.tsx`)
- **Linha 1 (Sempre visível):**
  1. **`🔍 Buscar atleta por nome...`** (input largo e protagonista à esquerda, filtrando instantaneamente com debounce de 250ms).
  2. **`Clube Atual`** (dropdown pesquisável / select limpo populado por `availableClubs`, com opção `"Todos os clubes"`).
  3. **`Posição`** (`Todas`, `GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `PON`, `ATA`).
  4. **`Ordenar por`** visível direto na barra (`Maior FitScore`, `Maior Nota`, `Maior Minutagem`, `Gols + Assist.`, `Mais Jovem`).
  5. **`+ Filtros (N)`** (botão para abrir/fechar filtros avançados) + **`Limpar`**.
- **Seletor de Escopo & Perfil em 1 linha limpa:**
  - Escopo de mercado (`Todos`, `Série B`, `Série A`, `Série C`, `Estaduais`, `Sul-Americano`) + seletor compacto de perfil (`Equilibrado | Titular | Revenda`) **sem repetir percentuais dentro dos botões** (os pesos ficam em tooltip `?` discreto).
- **Popover/Painel `+ Filtros`:**
  - **Faixa Etária rápida:** botões `Todas`, `Sub-23`, `24–28`, `29+` (mapeando `minAge`/`maxAge`) + slider de idade máxima opcional.
  - **Minutagem mínima**, **Nota mínima**, **`Sem alerta de DM`** (`healthyOnly`), **`Ocultar fora da folha (~R$ 2M)`** e **`Ocultar recém-contratados`**.
- **Limpeza radical de ruído:**
  - Remover os banners fixos técnicos da Série C e da explicação da API-Football para `VOL/LAT/PON` (mover para ícone `?` discreto no título/filtro).
  - **Cards/Linhas estilo Sofascore:** superfície limpa (`bg-white`), menos bordas internas, foto + nome + clube atual/liga + **3 métricas alinhadas** + **1 badge de FitScore**, cortando pílulas redundantes.

---

## 3. Frontend — Bloco B: Limpeza do Raio-X do Elenco & Dossiê (Padrão FotMob)

### 3.1. Raio-X do Elenco (`SquadAnalysisPage.tsx`)
- Remover textos comerciais/técnicos longos do cabeçalho (ex.: `"acesso livre, sem cadastro"`, legendas redundantes).
- Reduzir caixas dentro de caixas e usar o **Vermelho Coral** exclusivamente para carências/alertas reais.

### 3.2. Dossiê Comparativo (`PlayerComparePage.tsx`)
- Header executivo limpo (Nome, Clube, Idade, Posição, Veredito direto em 3 segundos).
- Barras de percentil limpas estilo FotMob e remoção de jargões de algoritmo (`"pesos redistribuídos"`, `"peso máximo"` de cada pilar — mostrar apenas as notas e a explicação humana clara).

---

## 4. Critérios de Aceite
1. `mvn test` em `backend-java/` 100% verde (incluindo teste de `currentClubName`, `minAge`, `healthyOnly` e `availableClubs`).
2. `npm run build` em `frontend/` com 0 erros.
3. QA ao vivo (Plinio) validando busca por nome em destaque, filtro por Clube Atual (ex.: filtrando um clube real e vendo apenas jogadores dele), faixas etárias rápidas, ordenação direta, redução de ruído visual e 0 erros HTTP/JS.
