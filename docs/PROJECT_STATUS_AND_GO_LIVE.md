# ScoutCoral — Levantamento Geral do Projeto & Prontidão para Produção (PRD)

**Data do levantamento:** 2026-12-27  
**Status atual:** **MVP Funcional Homologado em Desenvolvimento (`H2` local)** — **NÃO publicar em PRD ainda sem cumprir os pré-requisitos de infraestrutura abaixo.**

---

## 1. Arquitetura Atual do Sistema

| Camada | Stack | Estado |
|---|---|---|
| **Backend API** | Java 21 · Spring Boot 3.4.1 · Spring Security + JWT · Flyway (`V1`–`V31`) | 84 testes JUnit/MockMvc passando (`mvn -q test` = `0`) |
| **Banco Local / PRD** | Dev: H2 em memória (`MODE=PostgreSQL`) · PRD: `application-prod.yml` / `postgres` | Pronto para PostgreSQL 16 (Neon/Supabase), mas ainda rodando em H2 localmente |
| **Frontend Web** | React · TypeScript (`tsc -b`) · Vite 6 · Tailwind CSS | Build limpo (`FE_BUILD_EXIT=0`), rotas de Elenco, Radar, Alvos, Dossiê e A×B |
| **Ingestão de Dados** | `etl-python` + API-Football v3 (plano Pro, 7.500 req/dia) | Base real com 1.298+ atletas monitorados, elenco 2027 do Santa Cruz (25 atletas) e histórico `2022–2026` |

---

## 2. O que foi Homologado (Blocos 1 & 2)

### Módulos & Fluxos Validados ao Vivo
1. **Raio-X do Elenco (`?tab=squad`):**
   - Campinho Tático (5 formações: `4-3-3`, `4-2-3-1`, `4-4-2`, `3-5-2`, `3-4-3`) com justificativa em 3 pilares (`Na bola 55%`, `Ritmo & lastro 35%`, `Disputa na vaga`) ao clicar em qualquer titular.
   - Matriz de Profundidade e Diagnóstico por Posição para todas as **7 posições** (`GOL`, `ZAG`, `LAT`, `VOL`, `MEI`, `PON`, `ATA`) com histórico multi-temporada (`2022–2026`), competições detalhadas (`V30`), fallbacks honestos quando amostra `< 450'` em 2026, e ausência de ruído falso de `Dados insuficientes` por falta de contrato público.
   - Tabela `Elenco Atual (25)` responsiva com scroll interno sem quebra em `1280x800` e `390x844`.
2. **Radar de Mercado (`?tab=radar`):**
   - Barra simplificada com Busca por nome, Clube atual (`ClubSearchCombobox`), Posição, Ordenar por, abas de liga, perfis de FitScore e `Limpar filtros` preservando o recorte padrão (`age=30&min=30`).
   - Quick View, Dossiê (`?tab=compare`), Comparação A×B (`?tab=h2h`), modo `Gráfico` e paginação.
3. **Meus Alvos / Shortlist (`?tab=shortlist`):**
   - Vínculo correto de posição e FitScore ao salvar atletas de qualquer posição (sem exigir `ROLE_ADMIN` para `club_needs`, via `ShortlistService.resolveClubNeedForUpsert`).
   - Preservação de `consultedSalaryRange`, `negotiationStage` e `videoUrl` ao salvar parecer no Dossiê.
   - Remoção com confirmação inline sem corte horizontal.
4. **Autenticação (`Entrar` / `Criar conta`):**
   - Cadastro, login, logout, validação de formulário, JWT e rate limiting (`AuthRateLimitFilter`) validados.
   - Login com Google já implementado (`GoogleSignInButton.tsx` + `AuthService.java`), porém oculto enquanto `VITE_GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_ID` estiverem vazios.

---

## 3. Auditoria de Segurança (AppSec / OWASP)

### O que já está protegido no código
- `SecurityConfig.java`: `POST/PUT/DELETE /api/v1/clubs/*/needs` restritos a `ROLE_ADMIN`; `/api/v1/scouting/shortlists/**` exigem autenticação e validam posse do usuário (`userId`).
- `AuthRateLimitFilter.java`: proteção contra força bruta em `/api/v1/auth/login` e `/register`.
- `ShortlistService.java`: validação de URL segura (`https://`) para links de vídeo e proibição de logar notas privadas/faixa salarial.
- `application-prod.yml`: exige `JWT_SECRET` forte (`require-strong-secret: true`) e restringe `CORS_ALLOWED_ORIGINS`.

### Gaps que IMPEDEM subir em PRD hoje
1. **Banco em memória (H2):** se subir com o perfil padrão, todos os usuários criados e shortlists são apagados a cada reinício. **Obrigatório** provisionar PostgreSQL 16 gerenciado (Neon ou Supabase) e validar todas as 31 migrations (`V1`–`V31`) rodando contra PostgreSQL real (`spring.profiles.active=prod,postgres`).
2. **Google OAuth não configurado:** configurar `GOOGLE_CLIENT_ID` no backend e `VITE_GOOGLE_CLIENT_ID` no build do frontend para ativar o botão "Continuar com o Google".
3. **Variáveis de ambiente em PRD:** definir `JWT_SECRET` aleatório (>= 32 bytes), `SPRING_DATASOURCE_URL/USERNAME/PASSWORD`, `CORS_ALLOWED_ORIGINS` com o domínio real, e garantir que `API_FOOTBALL_KEY` fique apenas nos jobs de ETL/backend (nunca no bundle `VITE_*`).
4. **SEO, LGPD e Observabilidade em PRD:** validar `sitemap.xml`, `robots.txt`, domínio canônico, página `404` e Google Analytics/consentimento de cookies no domínio final, além de rodar **Playwright E2E** contra o ambiente de homologação (staging) conectado ao PostgreSQL antes de abrir o link ao público.

---

## 4. Plano Recomendado de Go-Live (Próximos Passos)

1. **Passo 1 — Banco PostgreSQL 16 + Smoke Test `V1..V31`:** subir instância gratuita no Neon/Supabase e rodar a API com `--spring.profiles.active=postgres` para confirmar que todas as 31 migrations passam sem erro de dialeto SQL.
2. **Passo 2 — Credenciais & Google OAuth:** gerar `JWT_SECRET` forte, criar Client ID OAuth no Google Cloud Console (origens autorizadas: `localhost:5173` + domínio PRD) e configurar no backend/frontend.
3. **Passo 3 — Deploy em Staging (Render/Railway + Vercel/Cloudflare Pages):** publicar backend + frontend em URL de teste, rodar **teste regressivo completo + PageSpeed** antes de divulgar no X.
4. **Passo 4 — Go-Live Público:** abrir para a torcida com monitoramento de logs (`5xx`, `429`, latência) e rotina periódica do `etl-python` para manter o elenco e o mercado atualizados.
