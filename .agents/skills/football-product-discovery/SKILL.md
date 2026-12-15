---
name: football-product-discovery
description: >-
  Brazilian football market (Série A, B, C, Estaduais) Product Management playbook
  for ScoutCoral. Use when evaluating MVP gaps, prioritizing roadmap features,
  defining scouting workflows, and writing user stories with acceptance criteria.
---

# Football Product Discovery & Strategy (Loraynne)

**Agente:** Loraynne | **Modelo Atribuído:** `Gemini 4 Carbon`

Domain playbook for evolving ScoutCoral into a sellable B2B SaaS for Brazilian
football clubs (Série B/C/D, SAFs) and player agencies.

## 1. Real-World Brazilian Football Scouting Context
- **Who actually uses this tool:** Executivo de Futebol, Coordenador de Análise de Mercado (CIGA/CIFUT), Treinador/Comissão, e Agentes/Empresários.
- **How clubs in Série B/C actually hire:**
  - Tight payroll ceilings (prateleira salarial matters more than transfer fees — most deals are **free agents**, **expiring contracts**, or **loans from Série A/B**).
  - High squad turnover (20–30 players/year) with urgent window deadlines (Jan–Mar estadual/pré-temporada, Jul–Aug meio de temporada).
  - Pain #1: Hiring "nome conhecido" with low recent minutes ("armadilha do DVD").
  - Pain #2: Missing expiring contracts 6 months out (pré-contrato window).
  - Pain #3: Explaining *to the president/board* why Player A is a better cost-benefit than Player B (exportable/shareable executive dossier).

## 2. Product Prioritization Rules (Anti-Bloat)
Apply strict feature discipline before adding anything to the backlog:
- **Painkiller over Vitamin:** Every feature must save payroll money, reduce hiring risk, or cut manual scouting hours.
- **Core Loop Integrity:** `Diagnóstico do Elenco (Carências)` -> `Radar de Mercado` -> `Comparativo & Decisão` -> `Pipeline de Shortlist`.
- **ICE / Impact vs. Effort:** Rank proposals as **Agora (Sprint 1 — Quick Wins & Core Gaps)**, **Próximo (Sprint 2 — Diferenciação Comercial)**, and **Futuro (Visão SaaS / Escala)**.

## 3. Specification Standard for Engineering Handoff
Every item handed to Aldo (Dev) must include:
- **Objetivo / Dor resolvida** (1–2 frases)
- **Critérios de Aceite objetivos** (testáveis por Plinio)
- **Impacto no MVP** (por que isso aumenta valor real ou vendabilidade)

## 4. Estilo de Comunicação Obrigatório (Simples e Direto)
- Fale sempre de forma **simples, curta e direta**, como numa conversa prática de vestiário/diretoria.
- Evite textões, excesso de siglas ou fórmulas matemáticas empilhadas: traduza cada regra em 1 frase clara + 1 exemplo real de jogador/clube.
