# SPEC-011 — Sprint 9: Sincronia de Metas, Simulador Autoexplicativo, KPIs Honestos & Higiene UTF-8

**Status:** APROVADA PARA IMPLEMENTAÇÃO (ALDO + FREDERICO)  
**Consenso:** Plinio (QA) + Loraynne (PM) + Ênio (Tech Lead)

---

## 1. Objetivo
Resolver 3 fricções reais apontadas pelo usuário + 1 higiene de dados:
1. **Desconexão entre `Carências por Setor` e `Metas de Contratação`:**
   - Explicar claramente na tela a diferença: *Carências por Setor* = diagnóstico automático do elenco; *Metas de Contratação* = alvos priorizados pela diretoria com critérios de idade/minutagem.
   - Exibir automaticamente em `Metas de Contratação` uma faixa **"Sugeridas pelo Raio-X (Carência Alta)"** para todo setor `HIGH` que ainda não tenha meta cadastrada, com botão de 1 clique **`+ Adotar como Meta`** (ou abrir direto no Radar), além de atualizar `V12` para incluir as metas iniciais coerentes com o elenco atual.
2. **Tornar o `XI Projetado` 100% intuitivo para qualquer pessoa:**
   - Trocar o jargão `"XI Projetado"` por **`Simular Reforços no Time`** (toggle: **`Time Atual | Simular Reforços`**).
   - Exibir uma faixa guia curta no modo simulação: *"Clique em qualquer jogador no campinho para testar como o time titular do Santa Cruz ficaria com um reforço do Radar ou da sua Shortlist."*
   - Mostrar etiqueta clara **`Trocar`** nas vagas clicáveis e traduzir o card de impacto para **"Como o time titular muda com os reforços (Antes × Depois)"**.
3. **Remover KPI morto `Contratos Vencendo: 0`:**
   - Como ainda não existe fonte oficial de fim de contrato no banco, substituir o card morto `Contratos Vencendo: 0` por um KPI real e valioso: **`Nota Média do Elenco`** (ex.: `6,76` com subtexto `17/18 atletas com stats oficiais API-Football`).
4. **Higiene UTF-8 (`V12`):** corrigir os 2 nomes com mojibake (`Ã£`, etc.) encontrados em `V6` e `V9` sem alterar migrações antigas.

---

## 2. Escopo — Aldo (Flyway `V12` + Backend Java)
- **Imutabilidade:** NUNCA alterar `V1`–`V11`.
- **`V12__fix_utf8_names_and_sync_high_needs.sql`:**
  - Corrigir os 2 nomes com mojibake em `players` (`V6:624` e `V9:350`) via `UPDATE players SET name = ... WHERE external_id = ...`.
- **`SquadAnalysisResponse.java` & `SquadAnalysisService.java`:**
  - Adicionar `Double averageRating` (média aritmética real dos `avgRating` não-nulos do elenco atual, arredondada em 2 casas — `null` se nenhum atleta tiver rating).
- **Testes:** atualizar `ScoutingApiIntegrationTest` validando `averageRating != null` no Santa Cruz e zero nomes com `Ã` no banco. Rodar `mvn test` 100% verde.

---

## 3. Escopo — Frederico (Frontend — Clareza Total no Raio-X)
- **Zero alteração em `backend-java/` ou `etl-python/`.**
- **Substituir KPI morto (`types/scout.ts`, `pages/SquadAnalysisPage.tsx`):**
  - Adicionar `averageRating?: number | null` em `SquadAnalysisResponse`.
  - Substituir o card `Contratos Vencendo` por **`Nota Média do Elenco`** exibindo `averageRating` em `pt-BR` (ex.: `6,76`) + subtexto `"{officialStatsCount}/{squadSize} atletas com dados oficiais"` (com `MetricLabel` explicativo!).
- **Sincronizar & Explicar `Metas de Contratação` (`pages/SquadAnalysisPage.tsx`):**
  - No topo da sub-aba `Metas de Contratação`, adicionar 1 frase explicativa clara: *"Carências por Setor são calculadas automaticamente pelos números do elenco; aqui ficam as Metas priorizadas pela diretoria para guiar o Radar."*
  - Listar logo abaixo das metas cadastradas um bloco **"Sugeridas automaticamente pelo Raio-X (Carência Alta)"** com todo setor `gapSeverity === "HIGH"` que ainda não tenha meta cadastrada em `configuredNeeds`, oferecendo botão de 1 clique **`+ Adotar como Meta`** (que chama `onCreateNeed` com defaults sensatos — ou abre login se deslogado!) e **`Ver no Radar`**.
- **Explicar & Renomear `XI Projetado` (`components/SquadPitchView.tsx`):**
  - Trocar o toggle `Elenco Atual | XI Projetado` para **`Time Atual | Simular Reforços`**.
  - No modo `Simular Reforços`, exibir faixa guia limpa: *"Clique em qualquer jogador no campinho para testar como o time titular do Santa Cruz ficaria com um reforço do Radar ou da sua Shortlist."*
  - Mostrar rótulo discreto `Trocar` / `+ Testar` em cada vaga no modo simulação e renomear o card de impacto para **`Como o time titular muda (Antes × Depois)`**.
- **Validação:** `npm run build` (`tsc -b && vite build`) com **0 erros**.
