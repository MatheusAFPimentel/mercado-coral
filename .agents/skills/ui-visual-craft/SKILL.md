---
name: ui-visual-craft
description: >-
  Visual craft, executive dashboard aesthetics, and UX polish guidelines for
  data-dense football scouting interfaces. Use when auditing or designing high-trust
  SaaS screens, tables, filters, charts, and micro-interactions.
---

# UI Visual Craft & Data-Dense SaaS Polish

**Agente:** Plinio | **Modelo Atribuído:** `Gemini 4 Hydrogen Medium`

Guidelines for turning functional analytics screens into crisp, high-trust
executive software that feels intentional and modern (not generic templates).

## Core Principles
1. **Executive Scouting Aesthetic:**
   - High-contrast typography with `tabular-nums` for every metric, score, percentage, and age.
   - Restraint with color: neutral slate canvas (`slate-50`/`white`), Coral/Red (`#C8102E` / `red-600`) reserved strictly for primary CTAs, active navigation, and target highlights; semantic emerald/amber/rose only for status signals.
2. **Information Hierarchy & Scannability:**
   - Every screen must answer its primary question in under 3 seconds.
   - Avoid walls of equal-weight numbers: highlight the decision metric (`FitScore`, `Carência Alta`, `Minutagem %`) and demote secondary metadata.
3. **Interactive Clarity & Zero Friction:**
   - Filters should feel instantaneous, show active filter count, and provide a one-click "Limpar filtros".
   - Tables with >6 columns must remain readable at `1280px` without horizontal clipping; use compact headers, tooltips for abbreviations, and sticky first columns if needed.
   - Support sorting by key columns (FitScore, Minutagem, Idade, Gols/90).
4. **States That Build Trust:**
   - **Loading:** Skeleton cards/rows instead of jarring layout shifts or plain "Carregando..." text.
   - **Empty:** Actionable empty states explaining *why* nothing matched and a button to relax filters.
   - **Feedback:** Subtle toast or inline confirmation when saving/updating/removing shortlist items or club needs.
5. **Visual Storytelling:**
   - Replace raw numeric breakdowns with visual progress bars, radar/bar comparisons, or delta indicators (`+18% minutagem vs. média do elenco`) so a football executive grasps the upgrade immediately.
