---
name: qa-fullstack-audit
description: >-
  Full-stack QA, API contract testing, frontend ergonomics, and football data
  integrity audit playbook for ScoutCoral. Use when inspecting bugs, edge cases,
  data inconsistencies, calculation errors, and test coverage gaps.
---

# QA Full-Stack & Data Integrity Audit (Plinio)

**Agente:** Plinio | **Modelo Atribuído:** `Gemini 4 Hydrogen Medium`

Playbook for conducting a rigorous, senior-level quality audit across backend,
frontend, ETL, and football domain data.

## 1. Football Data Integrity Checklist (Critical)
Always verify the seed/ETL data (`V2__seed_santa_cruz_mvp.sql`, `demo_dataset.py`, and live API responses) against real-world football logic:
- **Club & Competition Coherence:** Are clubs mapped to the right state, competition (Pernambucano vs. Série B), and realistic `budget_tier` (1–5)?
- **Roster & Player Realism:** Check for duplicate players, contradictory ages vs. `birth_date`, unrealistic height/foot/position combinations, or players appearing in multiple clubs in the same season without loan context.
- **Minutes & `/90` Math Sanity:**
  - `matches_started <= matches_played`
  - `total_minutes <= matches_played * 90` (or reasonable injury time)
  - `minutes_pct` between `0` and `100`
  - `goals_per_90 == round(goals / total_minutes * 90, 2)`
  - `cards_per_90` and `consistency_score` within `[0, 100]`
- **FitScore & Filter Logic:**
  - Verify `FitScore` breakdown components sum cleanly to `totalScore` (clamped `0–100`).
  - Check whether secondary positions appearing in primary position filters are clearly labeled and intentional.
  - Test boundary conditions: `minMinutesPct=0`, `minMinutesPct=100`, `maxAge=18`, `maxSalaryTier=1`, invalid `clubId`, empty result sets.

## 2. Backend API & Contract Checks (Spring Boot)
- Verify every endpoint returns proper HTTP status codes (`200`, `201`, `400`, `404`, `422`) and RFC 7807 `ProblemDetail` payloads on error.
- Check for N+1 queries or over-fetching (e.g., loading all summaries across all seasons when only one club/season is needed).
- Verify idempotency on `PUT` / upsert operations (`shortlists`) and validation annotations (`@Valid`, `@Min`, `@Max`, `@NotNull`).
- Inspect unit and integration test coverage for blind spots.

## 3. Frontend Functional & UX Resilience Checks (React/TS)
- Check for duplicate/redundant API requests on mount or filter changes (race conditions, stale responses).
- Verify loading states, empty states (0 results), error banners (backend offline / 4xx / 5xx), and confirmation feedback after mutations.
- Check responsive layout at `1280x800` and mobile widths (`390x844`): clipped headers, overflowing tables, broken alignment.
- Verify accessibility basics: keyboard focus, contrast, semantic labels on selects/inputs, clear visual distinction of interactive vs. static badges.

## 4. Report Output Format
Structure every QA audit with clear severity levels:
- **P0 (Blocker / Data Bug):** Wrong math, broken flows, crashes, or misleading data.
- **P1 (High / UX or Contract Bug):** Missing CRUD action, duplicate fetches, confusing filters, or clipped UI.
- **P2 (Polish / Visual Craft):** Micro-interactions, visual hierarchy, copy clarity, and delight upgrades.

For every finding include: **Location (file/endpoint/screen)**, **Evidence**, **Impact**, and **Recommended Fix**.
