# MercadoCoral — Inteligência de Mercado & Recrutamento (MVP Santa Cruz)

Plataforma de scouting e análise de carências de elenco focada em clubes fora do eixo de elite (MVP configurado para o **Santa Cruz FC** no recorte **Campeonato Pernambucano + Brasileirão Série B 2027**).

## Arquitetura do Monorepo

- `backend-java/` — API REST em **Java 21 + Spring Boot 3**, **Spring Data JPA**, **Flyway** e **OpenAPI/Swagger** (regras de negócio, diagnóstico de elenco com Streams/Collections, cálculo de `fit_score` e tratamento global de exceções).
- `etl-python/` — Worker ETL em **Python 3.13** para ingestão de dados da **API-Football**, normalização de atletas/posições, cálculo de métricas `/90` e carga idempotente no PostgreSQL (com dataset realista de demonstração incluso).
- `frontend/` — Interface SaaS em **React + TypeScript + Vite + Tailwind CSS** com 3 fluxos principais: Raio-X do Elenco, Radar de Contratações e Comparativo Lado a Lado.
- `docker-compose.yml` — PostgreSQL 16 pronto para ambiente local de produção.

## Como rodar rapidamente

### 1. Backend Java (modo local imediato — sem precisar de Docker)
```bash
cd backend-java
mvn spring-boot:run
```
- API: `http://localhost:8080`
- Swagger UI: `http://localhost:8080/swagger-ui.html`

> Para rodar conectado ao **PostgreSQL** real:
> ```bash
> docker compose up -d
> cd backend-java
> mvn spring-boot:run -Dspring-boot.run.profiles=postgres
> ```

### 2. Frontend React
```bash
cd frontend
npm install
npm run dev
```
- App: `http://localhost:5173`

### 3. ETL Python
```bash
cd etl-python
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m scout_etl.main --source demo --export-sql ../backend-java/src/main/resources/db/migration/V2__seed_santa_cruz_mvp.sql
```
