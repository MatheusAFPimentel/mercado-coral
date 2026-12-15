---
name: senior-dev-delivery
description: >-
  Senior software engineering delivery standards for ScoutCoral (Java 21/Spring
  Boot 3, PostgreSQL/Flyway, Python ETL, React/TypeScript). Use when implementing
  features, fixing QA bugs, writing tests, and committing clean changes.
---

# Senior Dev Delivery Standards (Aldo)

**Agente:** Aldo | **Modelo Atribuído:** `Claude Sonnet 5.5`

Engineering standards for maintaining high code quality, readability, and
learning value across the ScoutCoral monorepo.

## Backend (Java 21 + Spring Boot 3)
- Keep controllers thin; place domain logic in services and pure calculators (`FitScoreCalculator`).
- Use immutable Java `record` DTOs for all request/response contracts; never leak JPA entities.
- Validate inputs with Bean Validation (`@Valid`) and map errors centrally via `GlobalExceptionHandler` (`ProblemDetail` RFC 7807).
- Never modify existing applied Flyway migrations once shipped in production; during MVP dev, keep `V1`/`V2` clean and deterministic or add `V3__...sql`.
- Write JUnit 5 unit tests for domain rules and MockMvc integration tests for every new/changed endpoint.

## Data / ETL (Python 3.13)
- Keep transformations pure and unit-tested (`pytest`).
- Guarantee idempotency (`ON CONFLICT ... DO UPDATE`) so re-running ETL never duplicates rows.
- Validate invariants (no division by zero, clamped percentages, normalized position codes).

## Frontend (React + TypeScript + Tailwind)
- Maintain strict TypeScript (`tsc -b` with zero errors).
- Avoid duplicate API calls on state transitions; use `AbortController` or consolidated state updates.
- Keep components modular, accessible, and responsive.

## Git & Verification
- Before finishing any task: run `pytest`, `mvn test`, and `npm run build`.
- Use atomic Conventional Commits (`feat:`, `fix:`, `test:`, `refactor:`, `docs:`).
