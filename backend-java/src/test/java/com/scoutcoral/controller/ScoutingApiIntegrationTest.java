package com.scoutcoral.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.scoutcoral.domain.Player;
import com.scoutcoral.domain.User;
import com.scoutcoral.repository.PlayerRepository;
import com.scoutcoral.repository.PlayerSeasonSummaryRepository;
import com.scoutcoral.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.security.rate-limit.enabled=false")
class ScoutingApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PlayerSeasonSummaryRepository summaryRepository;

    @Autowired
    private PlayerRepository playerRepository;

    @Autowired
    private UserRepository userRepository;

    private String registerAndGetToken(String name, String emailPrefix, String password) throws Exception {
        String email = emailPrefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@scoutcoral.dev";
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "%s",
                                  "email": "%s",
                                  "password": "%s"
                                }
                                """.formatted(name, email, password)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private String registerAdminAndGetToken(String name, String emailPrefix, String password) throws Exception {
        String email = emailPrefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@scoutcoral.dev";
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "%s",
                                  "email": "%s",
                                  "password": "%s"
                                }
                                """.formatted(name, email, password)))
                .andExpect(status().isCreated());

        User user = userRepository.findByEmailIgnoreCase(email).orElseThrow();
        user.setRole("ADMIN");
        userRepository.save(user);

        MvcResult loginRes = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "%s",
                                  "password": "%s"
                                }
                                """.formatted(email, password)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.role").value("ADMIN"))
                .andReturn();
        return objectMapper.readTree(loginRes.getResponse().getContentAsString()).get("token").asText();
    }

    private long getFocusClubId() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/v1/clubs/focus"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    @Test
    void shouldReturnSantaCruzAsFocusClubAndExpose18RealPublicPlayersWithHonest2026Enrichment() throws Exception {
        // V6 expands official 2026 Serie B market (755) + 7 Santa Cruz 2027 squad players with real 2026 stats
        assertThat(summaryRepository.count()).isGreaterThan(750L);

        MvcResult focusRes = mockMvc.perform(get("/api/v1/clubs/focus"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
                .andExpect(jsonPath("$.externalId").value("club-sta"))
                .andExpect(jsonPath("$.name").value("Santa Cruz FC"))
                .andExpect(jsonPath("$.shortName").value("STA"))
                .andReturn();

        long santaClubId = objectMapper.readTree(focusRes.getResponse().getContentAsString()).get("id").asLong();

        MvcResult squadRes = mockMvc.perform(get("/api/v1/clubs/{id}/squad-analysis", santaClubId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.club.shortName").value("STA"))
                .andExpect(jsonPath("$.squadSize").value(25))
                .andExpect(jsonPath("$.averageAge").isNumber())
                .andExpect(jsonPath("$.averageRating").isNumber())
                .andExpect(jsonPath("$.averageRating", allOf(greaterThan(0.0), lessThanOrEqualTo(10.0))))
                .andExpect(jsonPath("$.officialStatsCount").value(18))
                .andExpect(jsonPath("$.readyXiCount", allOf(greaterThanOrEqualTo(0), lessThanOrEqualTo(11))))
                .andExpect(jsonPath("$.youthCount").value(6))
                .andExpect(jsonPath("$.medicalAlertCount", greaterThanOrEqualTo(0)))
                .andExpect(jsonPath("$.positionGaps", hasSize(7)))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'GOL')].gapSeverity", contains("LOW")))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'GOL')].reliablePlayers", contains(2)))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'LAT')].gapSeverity", contains("MEDIUM")))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'LAT')].reliablePlayers", contains(2)))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'VOL')].gapSeverity", contains("MEDIUM")))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'MEI')].gapSeverity", contains("HIGH")))
                .andExpect(jsonPath("$.configuredNeeds", hasSize(greaterThanOrEqualTo(2))))
                .andReturn();

        JsonNode root = objectMapper.readTree(squadRes.getResponse().getContentAsString());
        JsonNode players = root.get("players");
        assertThat(players).hasSize(25);

        int officialRosterCount = 0;
        int newsRumorRosterCount = 0;
        int withOfficialStats = 0;
        int withoutStats = 0;
        int youthPromotedCount = 0;
        for (JsonNode p : players) {
            // Never invent private contract or salary data
            assertThat(p.get("salaryTierEstimate").isNull()).isTrue();
            assertThat(p.get("contractUntil").isNull()).isTrue();

            boolean isYouth = p.get("youthPromoted").asBoolean();
            if (isYouth) {
                youthPromotedCount++;
                // Promoted U-20 players have no invented birth_date or professional stats
                assertThat(p.get("age").isNull()).isTrue();
                assertThat(p.get("hasOfficialStats").asBoolean()).isFalse();
                assertThat(p.get("minutesPct").isNull()).isTrue();
                assertThat(p.get("dataConfidence").asText()).isEqualTo("NEWS_RUMOR");
                assertThat(p.get("dataSource").asText()).contains("BID Dez/2026");
                withoutStats++;
                newsRumorRosterCount++;
                continue;
            }

            // All 18 senior Santa Cruz players have official birthDate from API-Football v3 (V6 + V10)
            assertThat(p.get("age").isNull()).isFalse();

            if (p.get("hasOfficialStats").asBoolean()) {
                assertThat(p.get("minutesPct").isNull()).isFalse();
                assertThat(p.get("goalsPer90").isNull()).isFalse();
                assertThat(p.get("prevSeasonYear").asInt()).isEqualTo(2025);
                assertThat(p.get("prevSeasonMatches").asInt()).isGreaterThan(0);
                assertThat(p.get("prevSeasonMinutes").asInt()).isGreaterThan(0);
                withOfficialStats++;
            } else {
                // Gabriel Souza has no official minutes in API-Football -> never invent stats
                assertThat(p.get("name").asText()).isEqualTo("Gabriel Souza");
                assertThat(p.get("minutesPct").isNull()).isTrue();
                assertThat(p.get("goalsPer90").isNull()).isTrue();
                assertThat(p.get("prevSeasonYear").isNull()).isTrue();
                assertThat(p.get("prevSeasonMatches").isNull()).isTrue();
                assertThat(p.get("prevSeasonMinutes").isNull()).isTrue();
                withoutStats++;
            }

            if ("Matheus Albino".equals(p.get("name").asText())) {
                assertThat(p.get("dataConfidence").asText()).isEqualTo("OFFICIAL");
                assertThat(p.get("dataSource").asText()).isEqualTo("Santa Cruz FC Oficial");
                assertThat(p.get("prevSeasonYear").asInt()).isEqualTo(2025);
                assertThat(p.get("prevSeasonMatches").asInt()).isEqualTo(55);
                assertThat(p.get("prevSeasonMinutes").asInt()).isEqualTo(5072);
                officialRosterCount++;
            } else {
                assertThat(p.get("dataConfidence").asText()).isEqualTo("NEWS_RUMOR");
                assertThat(p.get("sourceNote").asText()).contains("Imprensa esportiva");
                newsRumorRosterCount++;
            }
        }
        assertThat(officialRosterCount).isEqualTo(1);
        assertThat(newsRumorRosterCount).isEqualTo(24);
        assertThat(withOfficialStats).isEqualTo(18);
        assertThat(withoutStats).isEqualTo(7);
        assertThat(youthPromotedCount).isEqualTo(6);

        // V12 UTF-8 hygiene & V13 double-space cleanup: zero mojibake ('Ã') and zero double spaces in players table
        var allPlayers = playerRepository.findAll();
        assertThat(allPlayers)
                .extracting(Player::getName)
                .noneMatch(name -> name != null && name.contains("Ã"))
                .noneMatch(name -> name != null && name.contains("  "))
                .contains("João Miguel", "Isaías Pereira", "João Pedro Chermont");
    }

    @Test
    void shouldAllowPublicReadAccessWithoutJwtAndReturnOfficial2026MarketCandidates() throws Exception {
        long santaClubId = getFocusClubId();

        // Recommendations open without JWT; V5 provides real official 2026 market athletes from API-Football v3
        MvcResult recRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("minMinutesPct", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetClub.shortName").value("STA"))
                .andExpect(jsonPath("$.recommendations", hasSize(greaterThan(0))))
                .andReturn();

        JsonNode recommendations = objectMapper.readTree(recRes.getResponse().getContentAsString()).get("recommendations");
        for (JsonNode candidate : recommendations) {
            assertThat(candidate.get("dataConfidence").asText()).isEqualTo("OFFICIAL");
            assertThat(candidate.get("dataSource").asText()).isEqualTo("API-Football v3");
            assertThat(candidate.get("hasOfficialStats").asBoolean()).isTrue();
            assertThat(candidate.get("salaryTierEstimate").isNull()).isTrue();
            assertThat(candidate.get("contractUntil").isNull()).isTrue();
            assertThat(candidate.get("currentClubName").asText()).doesNotContainIgnoringCase("Santa Cruz");
            assertThat(candidate.get("name").asText()).isNotEqualToIgnoringCase("Anselmo Ramon");
        }

        // Compare open without JWT (comparing Matheus Albino — now enriched with real 2026 stats from CRB)
        JsonNode squad = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/clubs/{id}/squad-analysis", santaClubId))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );
        long matheusId = squad.get("players").get(0).get("playerId").asLong();

        mockMvc.perform(get("/api/v1/players/{playerId}/compare", matheusId)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.candidate.hasOfficialStats").value(true))
                .andExpect(jsonPath("$.candidate.shortlistStatus").value(nullValue()))
                .andExpect(jsonPath("$.existingAnalystNotes").value(nullValue()));
    }

    @Test
    void shouldEnforceFullAuthFlowWithAntiEnumerationAndRejectUnauthenticatedProtectedRoutes() throws Exception {
        String uniqueEmail = "torcedor-" + UUID.randomUUID().toString().substring(0, 8) + "@santacruz.pe";

        // 1. Weak password rejected with 400
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Torcedor Coral",
                                  "email": "%s",
                                  "password": "123"
                                }
                                """.formatted(uniqueEmail)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Dados inválidos"));

        // 2. Register succeeds with 201, always assigns USER role (anti-mass-assignment), and never exposes passwordHash
        MvcResult regResult = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Torcedor Coral",
                                  "email": "%s",
                                  "password": "SenhaForte123",
                                  "role": "ADMIN"
                                }
                                """.formatted(uniqueEmail)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.expiresInSeconds").value(86400))
                .andExpect(jsonPath("$.user.name").value("Torcedor Coral"))
                .andExpect(jsonPath("$.user.email").value(uniqueEmail))
                .andExpect(jsonPath("$.user.role").value("USER"))
                .andExpect(jsonPath("$.user.passwordHash").doesNotExist())
                .andReturn();

        String token = objectMapper.readTree(regResult.getResponse().getContentAsString()).get("token").asText();

        // 3. Duplicate email (case-insensitive) rejected with 409 Conflict
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Outro Nome",
                                  "email": "%s",
                                  "password": "OutraSenha123"
                                }
                                """.formatted(uniqueEmail.toUpperCase())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Já existe uma conta cadastrada com este e-mail."));

        // 4. Login valid -> 200
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "%s",
                                  "password": "SenhaForte123"
                                }
                                """.formatted(uniqueEmail)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.role").value("USER"));

        // 5. Login wrong password -> 401 generic (anti-enumeration)
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "%s",
                                  "password": "SenhaErrada999"
                                }
                                """.formatted(uniqueEmail)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("E-mail ou senha inválidos."));

        // 6. Login non-existent email -> same 401 generic message
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "naoexiste@santacruz.pe",
                                  "password": "QualquerSenha123"
                                }
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("E-mail ou senha inválidos."));

        // 7. /me without token -> 401; with token -> 200
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("Não autorizado"));

        mockMvc.perform(get("/api/v1/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(uniqueEmail))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        // 8. Protected endpoints without token -> 401
        mockMvc.perform(get("/api/v1/scouting/shortlists").param("clubId", "1"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/v1/scouting/shortlists")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"clubNeedId": 1, "playerId": 1, "status": "WATCHING"}
                                """))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/clubs/1/needs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"position": "VOL", "priority": "HIGH", "minMinutesPct": 50.0, "maxAge": 30, "maxSalaryTier": 2}
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void shouldIsolateShortlistStrictlyBetweenUserAAndUserBAndEnforceAntiIdor() throws Exception {
        String tokenA = registerAndGetToken("Analista A", "user-a", "SenhaSeguraA1");
        String tokenB = registerAndGetToken("Analista B", "user-b", "SenhaSeguraB1");
        String adminToken = registerAdminAndGetToken("Admin Needs", "admin-needs", "SenhaAdmin123");

        long santaClubId = getFocusClubId();
        JsonNode squad = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/clubs/{id}/squad-analysis", santaClubId))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );
        long santaPlayerId = squad.get("players").get(0).get("playerId").asLong();
        long santaNeedId = squad.get("configuredNeeds").get(0).get("id").asLong();

        // Rule: Cannot add own-club player to Santa Cruz shortlist -> 422
        mockMvc.perform(put("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clubNeedId": %d,
                                  "playerId": %d,
                                  "status": "WATCHING",
                                  "analystNotes": "Tentativa inválida"
                                }
                                """.formatted(santaNeedId, santaPlayerId)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value("Não é possível adicionar um atleta do próprio elenco na shortlist de mercado."));

        // Create a need for club 2 (Náutico) using ADMIN so Santa Cruz player is a valid market candidate for club 2
        MvcResult createdNeed = mockMvc.perform(post("/api/v1/clubs/2/needs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "position": "GOL",
                                  "priority": "HIGH",
                                  "minMinutesPct": 40.0,
                                  "maxAge": 30,
                                  "maxSalaryTier": 3,
                                  "notes": "Carência para teste de isolamento"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        long club2NeedId = objectMapper.readTree(createdNeed.getResponse().getContentAsString()).get("id").asLong();

        // User A saves player to shortlist for club 2
        MvcResult upsertRes = mockMvc.perform(put("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clubNeedId": %d,
                                  "playerId": %d,
                                  "status": "WATCHING",
                                  "analystNotes": "Anotação privada do Analista A"
                                }
                                """.formatted(club2NeedId, santaPlayerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WATCHING"))
                .andReturn();
        long shortlistId = objectMapper.readTree(upsertRes.getResponse().getContentAsString()).get("id").asLong();

        // User A sees 1 item in GET /shortlists
        mockMvc.perform(get("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .param("clubId", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].analystNotes").value("Anotação privada do Analista A"));

        // User B sees 0 items in GET /shortlists (strict user_id isolation)
        mockMvc.perform(get("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenB)
                        .param("clubId", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        // Compare endpoint shows User A's notes ONLY to User A, not to User B or anonymous
        mockMvc.perform(get("/api/v1/players/{playerId}/compare", santaPlayerId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .param("clubId", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.existingAnalystNotes").value("Anotação privada do Analista A"));

        mockMvc.perform(get("/api/v1/players/{playerId}/compare", santaPlayerId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenB)
                        .param("clubId", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.existingAnalystNotes").value(nullValue()));

        // User B CANNOT delete User A's shortlist item -> 404 (anti-IDOR)
        mockMvc.perform(delete("/api/v1/scouting/shortlists/{id}", shortlistId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenB)
                        .param("clubId", "2"))
                .andExpect(status().isNotFound());

        // User A deletes own shortlist item -> 204
        mockMvc.perform(delete("/api/v1/scouting/shortlists/{id}", shortlistId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .param("clubId", "2"))
                .andExpect(status().isNoContent());

        // Cleanup club 2 need (requires ADMIN)
        mockMvc.perform(delete("/api/v1/clubs/2/needs/{needId}", club2NeedId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isNoContent());
    }

    @Test
    void shouldEnforceAdminRbacOnClubNeedsAndRejectRoleUserWith403() throws Exception {
        String userToken = registerAndGetToken("Torcedor Comum", "rbac-user", "SenhaUser123");
        String adminToken = registerAdminAndGetToken("Diretor Admin", "rbac-admin", "SenhaAdmin123");

        String needPayload = """
                {
                  "position": "VOL",
                  "priority": "HIGH",
                  "minMinutesPct": 50.0,
                  "maxAge": 30,
                  "maxSalaryTier": 2,
                  "notes": "Teste RBAC"
                }
                """;

        // ROLE_USER is strictly forbidden (403) on POST/PUT/DELETE club_needs
        mockMvc.perform(post("/api/v1/clubs/2/needs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(needPayload))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Acesso negado"));

        mockMvc.perform(put("/api/v1/clubs/2/needs/1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(needPayload))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(delete("/api/v1/clubs/2/needs/1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // ROLE_ADMIN can read /me with role=ADMIN and create, update, and delete club_needs
        mockMvc.perform(get("/api/v1/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("ADMIN"));

        MvcResult created = mockMvc.perform(post("/api/v1/clubs/2/needs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(needPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.position").value("VOL"))
                .andReturn();
        long needId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(put("/api/v1/clubs/2/needs/{needId}", needId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "position": "MEI",
                                  "priority": "MEDIUM",
                                  "minMinutesPct": 45.0,
                                  "maxAge": 29,
                                  "maxSalaryTier": 2,
                                  "notes": "Atualizada por ADMIN"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.position").value("MEI"))
                .andExpect(jsonPath("$.priority").value("MEDIUM"));

        mockMvc.perform(delete("/api/v1/clubs/2/needs/{needId}", needId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isNoContent());
    }

    @Test
    void shouldValidateQueryAndBodyParametersWithoutLeakingInternalClassNames() throws Exception {
        String token = registerAndGetToken("Validador", "validator", "SenhaValida123");

        String[] bodies = new String[]{
                mockMvc.perform(get("/api/v1/scouting/recommendations")
                                .param("clubId", "1")
                                .param("maxAge", "5"))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.detail").value("Parâmetros de consulta inválidos."))
                        .andReturn().getResponse().getContentAsString(),

                mockMvc.perform(get("/api/v1/scouting/recommendations")
                                .param("clubId", "1")
                                .param("position", "INVALID"))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.detail").value("Parâmetro inválido: position"))
                        .andReturn().getResponse().getContentAsString(),

                mockMvc.perform(get("/api/v1/scouting/recommendations"))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.detail").value("Parâmetro obrigatório ausente: clubId"))
                        .andReturn().getResponse().getContentAsString(),

                mockMvc.perform(put("/api/v1/scouting/shortlists")
                                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{ invalid json"))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.detail").value("Corpo da requisição inválido ou malformado."))
                        .andReturn().getResponse().getContentAsString()
        };

        for (String body : bodies) {
            assertThat(body).doesNotContain("com.scoutcoral");
            assertThat(body).doesNotContain("java.lang");
            assertThat(body).doesNotContain("org.springframework");
        }
    }

    @Test
    void shouldReturnProblemDetailWhenClubDoesNotExist() throws Exception {
        mockMvc.perform(get("/api/v1/clubs/9999/squad-analysis"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Recurso não encontrado"));
    }

    @Test
    void shouldReturnMarketOpportunitiesForSerieALoanAndSerieCStandoutAndSupportCompareAndShortlist() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. SERIE_A_LOAN (public read, 2026)
        MvcResult serieARes = mockMvc.perform(get("/api/v1/scouting/opportunities")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("tier", "SERIE_A_LOAN")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tier").value("SERIE_A_LOAN"))
                .andExpect(jsonPath("$.seasonLabel").value("Série A · Temporada 2026"))
                .andExpect(jsonPath("$.totalEvaluated", greaterThan(0)))
                .andExpect(jsonPath("$.opportunities", not(empty())))
                .andExpect(jsonPath("$.opportunities[0].seasonYear").value(2026))
                .andExpect(jsonPath("$.opportunities[0].dataConfidence").value("OFFICIAL"))
                .andExpect(jsonPath("$.opportunities[0].opportunityScore", greaterThanOrEqualTo(0.0)))
                .andExpect(jsonPath("$.opportunities[0].opportunityScore", lessThanOrEqualTo(100.0)))
                .andExpect(jsonPath("$.opportunities[0].opportunityTag", anyOf(is("Empréstimo Sub-24"), is("Pouco espaço na Série A"))))
                .andExpect(jsonPath("$.opportunities[0].opportunityReason", containsString("Série A 2026")))
                .andReturn();

        JsonNode serieAFirst = objectMapper.readTree(serieARes.getResponse().getContentAsString())
                .get("opportunities").get(0);
        long serieAPlayerId = serieAFirst.get("playerId").asLong();
        assertThat(serieAFirst.get("minutesPct").asDouble()).isLessThanOrEqualTo(50.0);

        // 2. SERIE_C_STANDOUT (public read, 2025)
        MvcResult serieCRes = mockMvc.perform(get("/api/v1/scouting/opportunities")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("tier", "SERIE_C_STANDOUT")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tier").value("SERIE_C_STANDOUT"))
                .andExpect(jsonPath("$.seasonLabel").value("Série C · Temporada 2025"))
                .andExpect(jsonPath("$.totalEvaluated", greaterThan(0)))
                .andExpect(jsonPath("$.opportunities", not(empty())))
                .andExpect(jsonPath("$.opportunities[0].seasonYear").value(2025))
                .andExpect(jsonPath("$.opportunities[0].dataConfidence").value("OFFICIAL"))
                .andExpect(jsonPath("$.opportunities[0].opportunityTag").value("Destaque Série C 2025"))
                .andExpect(jsonPath("$.opportunities[0].opportunityReason", containsString("Série C 2025")))
                .andReturn();

        JsonNode serieCFirst = objectMapper.readTree(serieCRes.getResponse().getContentAsString())
                .get("opportunities").get(0);
        long serieCPlayerId = serieCFirst.get("playerId").asLong();
        assertThat(serieCFirst.get("minutesPct").asDouble()).isGreaterThanOrEqualTo(55.0);

        // 3. Invalid tier -> 400 RFC 7807 without leaking internal class names
        String invalidTierBody = mockMvc.perform(get("/api/v1/scouting/opportunities")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("tier", "INVALID"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Parâmetro inválido"))
                .andExpect(jsonPath("$.detail").value("Parâmetro inválido: tier"))
                .andReturn().getResponse().getContentAsString();
        assertThat(invalidTierBody).doesNotContain("com.scoutcoral");
        assertThat(invalidTierBody).doesNotContain("java.lang");

        // 4. Compare endpoint works seamlessly for V9 opportunity players (is_current = false fallback)
        mockMvc.perform(get("/api/v1/players/{playerId}/compare", serieAPlayerId)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.candidate.playerId").value(serieAPlayerId))
                .andExpect(jsonPath("$.candidate.totalMinutes", greaterThan(0)));

        mockMvc.perform(get("/api/v1/players/{playerId}/compare", serieCPlayerId)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.candidate.playerId").value(serieCPlayerId))
                .andExpect(jsonPath("$.candidate.totalMinutes", greaterThan(0)));

        // 5. Shortlist upsert works for V9 opportunity player and reflects shortlistStatus when authenticated
        String token = registerAndGetToken("Analista Oportunidades", "opp-analyst", "SenhaOpp123");
        JsonNode squad = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/clubs/{id}/squad-analysis", santaClubId))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );
        long santaNeedId = squad.get("configuredNeeds").get(0).get("id").asLong();

        MvcResult saved = mockMvc.perform(put("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clubNeedId": %d,
                                  "playerId": %d,
                                  "status": "WATCHING",
                                  "analystNotes": "Monitorar empréstimo da Série A"
                                }
                                """.formatted(santaNeedId, serieAPlayerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.playerId").value(serieAPlayerId))
                .andExpect(jsonPath("$.status").value("WATCHING"))
                .andReturn();

        long shortlistId = objectMapper.readTree(saved.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(get("/api/v1/scouting/opportunities")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("clubId", String.valueOf(santaClubId))
                        .param("tier", "SERIE_A_LOAN")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.opportunities[0].shortlistStatus").value("WATCHING"));

        // Cleanup
        mockMvc.perform(delete("/api/v1/scouting/shortlists/{id}", shortlistId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isNoContent());
    }

    @Test
    void shouldUnifySerieASerieBAndSerieCInRadarRecommendationsByMarketScope() throws Exception {
        long santaClubId = getFocusClubId();

        // 0. Healthcheck endpoint must be public and verify DB readiness
        mockMvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.service").value("mercado-coral-api"));

        // 1. ALL (unified radar across Serie B 2026 + Serie A 2026 + Serie C 2025 -> > 1,100 evaluated)
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCandidatesEvaluated", greaterThan(1100)))
                .andExpect(jsonPath("$.recommendations", hasSize(20)))
                .andExpect(jsonPath("$.recommendations[0].seasonYear", anyOf(is(2025), is(2026))));

        // 2. SERIE_A_LOAN (Serie A 2026 with fair higher-tier scoring and no hidden minMinutesPct cutoff)
        MvcResult serieARes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_A_LOAN")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.minMinutesPct").value(0.0))
                .andExpect(jsonPath("$.totalCandidatesEvaluated", greaterThan(0)))
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andExpect(jsonPath("$.recommendations[0].competitionTier").value(1))
                .andExpect(jsonPath("$.recommendations[0].seasonYear").value(2026))
                .andExpect(jsonPath("$.recommendations[0].opportunityTag", anyOf(is("Empréstimo Sub-24"), is("Pouco espaço · Série A"))))
                .andExpect(jsonPath("$.recommendations[0].marketRealism", anyOf(is("REALISTIC"), is("STRETCH"))))
                .andExpect(jsonPath("$.recommendations[0].fitScore", greaterThanOrEqualTo(60.0)))
                .andExpect(jsonPath("$.recommendations[0].breakdown.strengths", hasItem("Atuou na Série A (nível competitivo acima da Série B)")))
                .andReturn();

        // 2a. Verify 2027 Brazilian division clubs in SERIE_B (Botafogo, Internacional present; America Mineiro moved to C)
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableClubs", hasItem("Botafogo")))
                .andExpect(jsonPath("$.availableClubs", hasItem("Internacional")))
                .andExpect(jsonPath("$.availableClubs", not(hasItem("America Mineiro"))));

        // 2b-ze. Verify Zé Lucas is resolved to his current club (Cruzeiro) and not Sport Recife
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("search", "Ze Lucas")
                        .param("realisticOnly", "false")
                        .param("hideRecentlyTransferred", "false")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations[0].name").value("Zé Lucas"))
                .andExpect(jsonPath("$.recommendations[0].currentClubName").value("Cruzeiro"));

        // 2b. VALUE_MARKET (Custo-Benefício) NEVER recommends UNREALISTIC/STRETCH Série A stars even if realisticOnly=false
        MvcResult valueMarketRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("profile", "VALUE_MARKET")
                        .param("marketScope", "ALL")
                        .param("realisticOnly", "false")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();
        for (JsonNode rec : objectMapper.readTree(valueMarketRes.getResponse().getContentAsString()).get("recommendations")) {
            assertThat(rec.get("marketRealism").asText()).isEqualTo("REALISTIC");
            assertThat(rec.get("name").asText()).doesNotContain("Vitor Roque", "Rollheiser");
        }

        JsonNode serieARecs = objectMapper.readTree(serieARes.getResponse().getContentAsString()).get("recommendations");
        for (JsonNode rec : serieARecs) {
            assertThat(rec.get("competitionTier").asInt()).isEqualTo(1);
            assertThat(rec.get("seasonYear").asInt()).isEqualTo(2026);
            assertThat(rec.get("opportunityTag").asText()).isIn("Empréstimo Sub-24", "Pouco espaço · Série A");
        }

        // 3. SERIE_C_STANDOUT (Brasileirão Série C: 2025 ou atualizado para 2026 via V13/V14)
        MvcResult serieCRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_C_STANDOUT")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCandidatesEvaluated", greaterThan(0)))
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andExpect(jsonPath("$.recommendations[0].competitionTier").value(3))
                .andExpect(jsonPath("$.recommendations[0].competitionName").value("Brasileirão Série C"))
                .andReturn();

        JsonNode serieCRecs = objectMapper.readTree(serieCRes.getResponse().getContentAsString()).get("recommendations");
        for (JsonNode rec : serieCRecs) {
            int year = rec.get("seasonYear").asInt();
            assertThat(rec.get("competitionTier").asInt()).isEqualTo(3);
            assertThat(rec.get("competitionName").asText()).isEqualTo("Brasileirão Série C");
            assertThat(year).isIn(2025, 2026);
            assertThat(rec.get("opportunityTag").asText()).isEqualTo("Destaque Série C " + year);
        }

        // 4. SERIE_B (Serie B 2026, opportunityTag == null)
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andExpect(jsonPath("$.recommendations[0].competitionTier").value(2))
                .andExpect(jsonPath("$.recommendations[0].opportunityTag").value(nullValue()));
    }

    @Test
    void shouldReturnConcretePositionExplanationAndFitHeadlineForHighAndLowerScores() throws Exception {
        long santaClubId = getFocusClubId();

        MvcResult res = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("minMinutesPct", "10")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        JsonNode recommendations = objectMapper.readTree(res.getResponse().getContentAsString()).get("recommendations");
        boolean sawHighHeadline = false;
        boolean sawLimiterHeadline = false;

        for (JsonNode rec : recommendations) {
            double fitScore = rec.get("fitScore").asDouble();
            JsonNode breakdown = rec.get("breakdown");
            String explanation = breakdown.get("explanation").asText();
            String fitHeadline = breakdown.get("fitHeadline").asText();

            assertThat(explanation)
                    .isNotBlank()
                    .doesNotContain("alta minutagem ·")
                    .doesNotContain("forte entrega na função")
                    .contains("—");

            assertThat(fitHeadline).isNotBlank();
            if (fitScore >= 80.0) {
                assertThat(fitHeadline).startsWith("Puxou para cima: ");
                sawHighHeadline = true;
            } else {
                assertThat(fitHeadline).startsWith("Segurou a nota: ");
                sawLimiterHeadline = true;
            }
        }

        // Also check lower-score candidates explicitly via SERIE_C_STANDOUT + minMinutesPct=0
        if (!sawLimiterHeadline) {
            MvcResult lowRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                            .param("clubId", String.valueOf(santaClubId))
                            .param("marketScope", "SERIE_C_STANDOUT")
                            .param("minMinutesPct", "0")
                            .param("limit", "50"))
                    .andExpect(status().isOk())
                    .andReturn();
            for (JsonNode rec : objectMapper.readTree(lowRes.getResponse().getContentAsString()).get("recommendations")) {
                if (rec.get("fitScore").asDouble() < 80.0) {
                    assertThat(rec.get("breakdown").get("fitHeadline").asText()).startsWith("Segurou a nota: ");
                    sawLimiterHeadline = true;
                    break;
                }
            }
        }

        assertThat(sawHighHeadline).isTrue();
        assertThat(sawLimiterHeadline).isTrue();
    }

    @Test
    void shouldReturnRealIntentCountsAndFilterByOnlyClubNeeds() throws Exception {
        long santaClubId = getFocusClubId();

        // Discover STRICTLY HIGH need positions of Santa Cruz (SPEC-009: never include MEDIUM)
        JsonNode squad = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/clubs/{id}/squad-analysis", santaClubId))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );
        java.util.Set<String> highNeedPositions = new java.util.HashSet<>();
        for (JsonNode gap : squad.get("positionGaps")) {
            String severity = gap.get("gapSeverity").asText();
            if ("HIGH".equals(severity)) {
                highNeedPositions.add(gap.get("position").asText());
            }
        }
        assertThat(highNeedPositions).isNotEmpty();

        // 1. Full market returns positive intentCounts for all 5 keys
        MvcResult allRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.intentCounts.clubNeeds", greaterThan(0)))
                .andExpect(jsonPath("$.intentCounts.u23Gems", greaterThan(0)))
                .andExpect(jsonPath("$.intentCounts.serieALoan", greaterThan(0)))
                .andExpect(jsonPath("$.intentCounts.ironStarters", greaterThan(0)))
                .andExpect(jsonPath("$.intentCounts.serieCStandouts", greaterThan(0)))
                .andReturn();

        JsonNode allJson = objectMapper.readTree(allRes.getResponse().getContentAsString());
        int totalAll = allJson.get("totalCandidatesEvaluated").asInt();
        int expectedClubNeedsCount = allJson.get("intentCounts").get("clubNeeds").asInt();
        assertThat(expectedClubNeedsCount).isLessThan(totalAll);

        // 2. onlyClubNeeds=true filters strictly to HIGH need positions and keeps real intentCounts
        MvcResult needsRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("onlyClubNeeds", "true")
                        .param("limit", "30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCandidatesEvaluated").value(expectedClubNeedsCount))
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andExpect(jsonPath("$.intentCounts.clubNeeds").value(expectedClubNeedsCount))
                .andExpect(jsonPath("$.intentCounts.u23Gems", greaterThan(0)))
                .andExpect(jsonPath("$.intentCounts.serieALoan", greaterThan(0)))
                .andExpect(jsonPath("$.intentCounts.ironStarters", greaterThan(0)))
                .andExpect(jsonPath("$.intentCounts.serieCStandouts", greaterThan(0)))
                .andReturn();

        JsonNode needsJson = objectMapper.readTree(needsRes.getResponse().getContentAsString());
        assertThat(needsJson.get("totalCandidatesEvaluated").asInt()).isLessThan(totalAll);

        for (JsonNode rec : needsJson.get("recommendations")) {
            String primary = rec.get("primaryPosition").asText();
            String secondary = rec.get("secondaryPosition").isNull() ? null : rec.get("secondaryPosition").asText();
            assertThat(highNeedPositions.contains(primary) || (secondary != null && highNeedPositions.contains(secondary)))
                    .as("Candidate %s (%s/%s) should strictly match HIGH club needs %s", rec.get("name").asText(), primary, secondary, highNeedPositions)
                    .isTrue();
        }
    }

    @Test
    void shouldReturnRealSerieBPercentilesAndTacticalArchetypeInCompareEndpoint() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. Serie B midfielder (MEI -> Construtor vs Marcador)
        MvcResult meiRecRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("position", "MEI")
                        .param("minMinutesPct", "40")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        long meiPlayerId = objectMapper.readTree(meiRecRes.getResponse().getContentAsString())
                .get("recommendations").get(0).get("playerId").asLong();

        MvcResult compareMeiRes = mockMvc.perform(get("/api/v1/players/{playerId}/compare", meiPlayerId)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.metricPercentiles", not(empty())))
                .andExpect(jsonPath("$.tacticalArchetype.primaryLabel").value("Construtor"))
                .andExpect(jsonPath("$.tacticalArchetype.secondaryLabel").value("Marcador"))
                .andExpect(jsonPath("$.tacticalArchetype.primaryScore", allOf(greaterThanOrEqualTo(0), lessThanOrEqualTo(100))))
                .andExpect(jsonPath("$.tacticalArchetype.secondaryScore", allOf(greaterThanOrEqualTo(0), lessThanOrEqualTo(100))))
                .andExpect(jsonPath("$.tacticalArchetype.summary", not(emptyOrNullString())))
                .andReturn();

        JsonNode meiPercentiles = objectMapper.readTree(compareMeiRes.getResponse().getContentAsString())
                .get("metricPercentiles");
        for (JsonNode p : meiPercentiles) {
            assertThat(p.get("key").asText()).isNotBlank();
            assertThat(p.get("label").asText()).isNotBlank();
            assertThat(p.get("percentile").asInt()).isBetween(1, 99);
            assertThat(p.get("summaryText").asText()).isNotBlank();
        }

        // 2. Serie B defender (ZAG -> Duelos & Imposição vs Saída de Bola)
        MvcResult zagRecRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("position", "ZAG")
                        .param("minMinutesPct", "40")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();
        long zagPlayerId = objectMapper.readTree(zagRecRes.getResponse().getContentAsString())
                .get("recommendations").get(0).get("playerId").asLong();

        mockMvc.perform(get("/api/v1/players/{playerId}/compare", zagPlayerId)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.metricPercentiles", not(empty())))
                .andExpect(jsonPath("$.tacticalArchetype.primaryLabel").value("Duelos & Imposição"))
                .andExpect(jsonPath("$.tacticalArchetype.secondaryLabel").value("Saída de Bola"));

        // 3. Serie B attacker (ATA -> Finalizador vs Criador)
        MvcResult ataRecRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("position", "ATA")
                        .param("minMinutesPct", "40")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();
        long ataPlayerId = objectMapper.readTree(ataRecRes.getResponse().getContentAsString())
                .get("recommendations").get(0).get("playerId").asLong();

        mockMvc.perform(get("/api/v1/players/{playerId}/compare", ataPlayerId)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.metricPercentiles", not(empty())))
                .andExpect(jsonPath("$.tacticalArchetype.primaryLabel").value("Finalizador"))
                .andExpect(jsonPath("$.tacticalArchetype.secondaryLabel").value("Criador"));

        // 4. Goalkeeper archetype (Matheus Albino, GOL -> Volume de Defesas vs Regularidade)
        JsonNode squad = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/clubs/{id}/squad-analysis", santaClubId))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );
        long matheusId = squad.get("players").get(0).get("playerId").asLong();

        mockMvc.perform(get("/api/v1/players/{playerId}/compare", matheusId)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.metricPercentiles", not(empty())))
                .andExpect(jsonPath("$.tacticalArchetype.primaryLabel").value("Volume de Defesas"))
                .andExpect(jsonPath("$.tacticalArchetype.secondaryLabel").value("Regularidade"))
                .andExpect(jsonPath("$.tacticalArchetype.primaryScore", allOf(greaterThanOrEqualTo(0), lessThanOrEqualTo(100))))
                .andExpect(jsonPath("$.tacticalArchetype.secondaryScore", allOf(greaterThanOrEqualTo(0), lessThanOrEqualTo(100))))
                .andExpect(jsonPath("$.tacticalArchetype.summary", not(emptyOrNullString())));
    }

    @Test
    void shouldSearchRadarByPlayerNameOrClubNameAndRejectOversizedSearch() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. Search by player name (case-insensitive)
        MvcResult playerSearchRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("search", "janderson")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        JsonNode jandersonRecs = objectMapper.readTree(playerSearchRes.getResponse().getContentAsString())
                .get("recommendations");
        assertThat(jandersonRecs).isNotEmpty();
        boolean foundJanderson = false;
        for (JsonNode rec : jandersonRecs) {
            if (rec.get("name").asText().toLowerCase().contains("janderson")) {
                foundJanderson = true;
            }
        }
        assertThat(foundJanderson).isTrue();

        // 2. Search by club name (case-insensitive)
        MvcResult clubSearchRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("search", "Palmeiras")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        JsonNode palmeirasRecs = objectMapper.readTree(clubSearchRes.getResponse().getContentAsString())
                .get("recommendations");
        assertThat(palmeirasRecs).isNotEmpty();
        for (JsonNode rec : palmeirasRecs) {
            boolean matchesPlayerOrClub = rec.get("name").asText().toLowerCase().contains("palmeiras")
                    || rec.get("currentClubName").asText().toLowerCase().contains("palmeiras");
            assertThat(matchesPlayerOrClub).isTrue();
        }

        // 3. Oversized search (> 80 chars) -> 400 RFC 7807 without leaking internal class names
        String oversized = "a".repeat(81);
        String errorBody = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("search", oversized))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Parâmetro inválido"))
                .andExpect(jsonPath("$.detail").value("Parâmetros de consulta inválidos."))
                .andReturn().getResponse().getContentAsString();
        assertThat(errorBody).doesNotContain("com.scoutcoral");
        assertThat(errorBody).doesNotContain("java.lang");
        assertThat(errorBody).doesNotContain("org.springframework");
    }

    @Test
    void shouldFilterUnrealisticSerieAStarsByDefaultAndExposeRealismBadgesOnSearchOrToggleOff() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. Default realisticOnly=true on SERIE_A_LOAN excludes UNREALISTIC/STRETCH players (e.g., Vitor Roque, Rollheiser)
        MvcResult realisticRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_A_LOAN")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        JsonNode realisticRoot = objectMapper.readTree(realisticRes.getResponse().getContentAsString());
        JsonNode realisticRecs = realisticRoot.get("recommendations");
        int realisticSerieACount = realisticRoot.get("intentCounts").get("serieALoan").asInt();
        int totalSerieAEvaluated = realisticRoot.get("totalCandidatesEvaluated").asInt();
        assertThat(realisticSerieACount).isGreaterThan(0);
        assertThat(realisticSerieACount).isLessThan(totalSerieAEvaluated);

        for (JsonNode rec : realisticRecs) {
            assertThat(rec.get("marketRealism").asText()).isIn("REALISTIC", "STRETCH");
            assertThat(rec.get("realismReason").asText()).isNotBlank();
            assertThat(rec.get("name").asText()).doesNotContainIgnoringCase("Vitor Roque");
            assertThat(rec.get("name").asText()).doesNotContainIgnoringCase("Rollheiser");
        }

        // 2. Searching by name without explicit realisticOnly shows UNREALISTIC players with their realism badge
        MvcResult vitorRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("search", "Vitor Roque")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        JsonNode vitorRecs = objectMapper.readTree(vitorRes.getResponse().getContentAsString()).get("recommendations");
        assertThat(vitorRecs.get(0).get("name").asText()).containsIgnoringCase("Vitor Roque");
        assertThat(vitorRecs.get(0).get("marketRealism").asText()).isEqualTo("UNREALISTIC");
        assertThat(vitorRecs.get(0).get("realismReason").asText()).isNotBlank();

        // 3. Searching Rollheiser also shows UNREALISTIC
        MvcResult rollRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("search", "Rollheiser")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        JsonNode rollRecs = objectMapper.readTree(rollRes.getResponse().getContentAsString()).get("recommendations");
        assertThat(rollRecs.get(0).get("name").asText()).containsIgnoringCase("Rollheiser");
        assertThat(rollRecs.get(0).get("marketRealism").asText()).isEqualTo("UNREALISTIC");

        // 4. Explicit realisticOnly=false on SERIE_A_LOAN returns UNREALISTIC/STRETCH players too
        MvcResult allSerieARes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_A_LOAN")
                        .param("realisticOnly", "false")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        boolean sawNonRealistic = false;
        for (JsonNode rec : objectMapper.readTree(allSerieARes.getResponse().getContentAsString()).get("recommendations")) {
            if (!"REALISTIC".equals(rec.get("marketRealism").asText())) {
                sawNonRealistic = true;
                break;
            }
        }
        assertThat(sawNonRealistic).isTrue();
    }

    @Test
    void shouldReturnDefensiveMidfieldersWhenFilteringRadarByVOL() throws Exception {
        long santaClubId = getFocusClubId();

        MvcResult volRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("position", "VOL")
                        .param("marketScope", "ALL")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.position").value("VOL"))
                .andExpect(jsonPath("$.totalCandidatesEvaluated", greaterThan(0)))
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        JsonNode volRoot = objectMapper.readTree(volRes.getResponse().getContentAsString());
        JsonNode volRecs = volRoot.get("recommendations");
        assertThat(volRecs.size()).isGreaterThan(0);
        for (JsonNode rec : volRecs) {
            assertThat(rec.get("marketRealism").asText()).isEqualTo("REALISTIC");
            String primary = rec.get("primaryPosition").asText();
            assertThat(primary).isIn("VOL", "MEI");
        }
    }

    @Test
    void shouldCompareTwoCandidatesHeadToHeadAndRejectIdenticalIds() throws Exception {
        long santaClubId = getFocusClubId();

        MvcResult recRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("position", "ATA")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", hasSize(greaterThanOrEqualTo(2))))
                .andReturn();

        JsonNode recs = objectMapper.readTree(recRes.getResponse().getContentAsString()).get("recommendations");
        long playerAId = recs.get(0).get("playerId").asLong();
        long playerBId = recs.get(1).get("playerId").asLong();

        // 1. Public 200 OK head-to-head comparison
        mockMvc.perform(get("/api/v1/players/compare-head-to-head")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("playerAId", String.valueOf(playerAId))
                        .param("playerBId", String.valueOf(playerBId))
                        .param("profile", "BALANCED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetClub.shortName").value("STA"))
                .andExpect(jsonPath("$.profile").value("BALANCED"))
                .andExpect(jsonPath("$.playerA.candidate.playerId").value(playerAId))
                .andExpect(jsonPath("$.playerB.candidate.playerId").value(playerBId))
                .andExpect(jsonPath("$.executiveVerdict", not(emptyOrNullString())));

        // 2. Identical IDs -> 422 Unprocessable Entity
        mockMvc.perform(get("/api/v1/players/compare-head-to-head")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("playerAId", String.valueOf(playerAId))
                        .param("playerBId", String.valueOf(playerAId)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value("Selecione dois jogadores diferentes para a comparação frente a frente."));
    }

    @Test
    void shouldPersistPrivateSalaryRangeAndNegotiationStageIsolatedByUserInShortlist() throws Exception {
        String tokenA = registerAndGetToken("Diretor A", "priv-dir-a", "SenhaPrivA1");
        String tokenB = registerAndGetToken("Diretor B", "priv-dir-b", "SenhaPrivB1");
        long santaClubId = getFocusClubId();

        JsonNode squad = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/clubs/{id}/squad-analysis", santaClubId))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );
        long santaNeedId = squad.get("configuredNeeds").get(0).get("id").asLong();

        MvcResult recRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("limit", "1"))
                .andExpect(status().isOk())
                .andReturn();
        long candidateId = objectMapper.readTree(recRes.getResponse().getContentAsString())
                .get("recommendations").get(0).get("playerId").asLong();

        MvcResult savedRes = mockMvc.perform(put("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clubNeedId": %d,
                                  "playerId": %d,
                                  "status": "CONTACTED",
                                  "analystNotes": "Agente respondeu positivo",
                                  "consultedSalaryRange": "R$ 35k - R$ 45k",
                                  "negotiationStage": "SONDAGEM_AGENTE"
                                }
                                """.formatted(santaNeedId, candidateId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.consultedSalaryRange").value("R$ 35k - R$ 45k"))
                .andExpect(jsonPath("$.negotiationStage").value("SONDAGEM_AGENTE"))
                .andReturn();
        long shortlistId = objectMapper.readTree(savedRes.getResponse().getContentAsString()).get("id").asLong();

        // User A retrieves persisted private negotiation fields
        mockMvc.perform(get("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].consultedSalaryRange").value("R$ 35k - R$ 45k"))
                .andExpect(jsonPath("$[0].negotiationStage").value("SONDAGEM_AGENTE"));

        // User B sees 0 items (strict user isolation)
        mockMvc.perform(get("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenB)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        // Cleanup
        mockMvc.perform(delete("/api/v1/scouting/shortlists/{id}", shortlistId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isNoContent());
    }

    @Test
    void shouldEvaluateDefensiveMeiAsVolInCompareAndHeadToHeadAgainstFernandinho() throws Exception {
        long santaClubId = getFocusClubId();

        // Pick two defensive MEI candidates returned by the Radar when filtering by VOL
        MvcResult volRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("position", "VOL")
                        .param("marketScope", "ALL")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", hasSize(greaterThanOrEqualTo(2))))
                .andReturn();

        JsonNode volRecs = objectMapper.readTree(volRes.getResponse().getContentAsString()).get("recommendations");
        JsonNode firstMeiAsVol = null;
        JsonNode secondMeiAsVol = null;
        for (JsonNode rec : volRecs) {
            if ("MEI".equals(rec.get("primaryPosition").asText())) {
                if (firstMeiAsVol == null) {
                    firstMeiAsVol = rec;
                } else {
                    secondMeiAsVol = rec;
                    break;
                }
            }
        }
        assertThat(firstMeiAsVol).isNotNull();
        assertThat(secondMeiAsVol).isNotNull();

        long playerAId = firstMeiAsVol.get("playerId").asLong();
        long playerBId = secondMeiAsVol.get("playerId").asLong();
        double radarFitScoreA = firstMeiAsVol.get("fitScore").asDouble();

        // 1. Compare with position=VOL must return Santa Cruz VOL incumbent (Fernandinho), coherent FitScore & percentiles
        MvcResult compareRes = mockMvc.perform(get("/api/v1/players/{playerId}/compare", playerAId)
                        .param("clubId", String.valueOf(santaClubId))
                        .param("position", "VOL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.candidate.playerId").value(playerAId))
                .andExpect(jsonPath("$.incumbentPlayersInPosition[*].name", hasItem("Fernandinho")))
                .andExpect(jsonPath("$.metricPercentiles", not(empty())))
                .andExpect(jsonPath("$.tacticalArchetype.primaryLabel").value("Construtor"))
                .andExpect(jsonPath("$.tacticalArchetype.secondaryLabel").value("Marcador"))
                .andReturn();

        double compareFitScoreA = objectMapper.readTree(compareRes.getResponse().getContentAsString())
                .get("candidate").get("fitScore").asDouble();
        assertThat(compareFitScoreA).isEqualTo(radarFitScoreA);

        // 2. Head-to-head with position=VOL must propagate evaluatedPosition to both finalists
        mockMvc.perform(get("/api/v1/players/compare-head-to-head")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("playerAId", String.valueOf(playerAId))
                        .param("playerBId", String.valueOf(playerBId))
                        .param("position", "VOL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.playerA.incumbentPlayersInPosition[*].name", hasItem("Fernandinho")))
                .andExpect(jsonPath("$.playerB.incumbentPlayersInPosition[*].name", hasItem("Fernandinho")));
    }

    @Test
    void shouldSupportAllSevenPositionsMinRatingAndAllSortOrders() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. Every single position in the UI selector must return real players (ZERO dead positions)
        for (String pos : new String[]{"GOL", "LAT", "ZAG", "VOL", "MEI", "PON", "ATA"}) {
            mockMvc.perform(get("/api/v1/scouting/recommendations")
                            .param("clubId", String.valueOf(santaClubId))
                            .param("position", pos)
                            .param("maxAge", "36")
                            .param("minMinutesPct", "0")
                            .param("limit", "10"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.recommendations", not(empty())));
        }

        // 2. minRating must actually filter out players below the threshold
        MvcResult minRatingRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("maxAge", "36")
                        .param("minMinutesPct", "0")
                        .param("minRating", "7.0")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();
        for (JsonNode rec : objectMapper.readTree(minRatingRes.getResponse().getContentAsString()).get("recommendations")) {
            assertThat(rec.get("avgRating").asDouble()).isGreaterThanOrEqualTo(7.0);
        }

        // 3. sortBy=AVG_RATING must order descending by avgRating
        MvcResult sortRatingRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("maxAge", "36")
                        .param("minMinutesPct", "20")
                        .param("sortBy", "AVG_RATING")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();
        JsonNode ratingList = objectMapper.readTree(sortRatingRes.getResponse().getContentAsString()).get("recommendations");
        assertThat(ratingList.get(0).get("avgRating").asDouble())
                .isGreaterThanOrEqualTo(ratingList.get(ratingList.size() - 1).get("avgRating").asDouble());

        // 4. sortBy=YOUNGEST must order ascending by age
        MvcResult sortYoungRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("maxAge", "36")
                        .param("minMinutesPct", "20")
                        .param("sortBy", "YOUNGEST")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();
        JsonNode youngList = objectMapper.readTree(sortYoungRes.getResponse().getContentAsString()).get("recommendations");
        assertThat(youngList.get(0).get("age").asInt())
                .isLessThanOrEqualTo(youngList.get(youngList.size() - 1).get("age").asInt());

        // 5. sortBy=MINUTES and GOAL_CONTRIBUTIONS must return valid ordered lists
        for (String sort : new String[]{"MINUTES", "GOAL_CONTRIBUTIONS"}) {
            mockMvc.perform(get("/api/v1/scouting/recommendations")
                            .param("clubId", String.valueOf(santaClubId))
                            .param("maxAge", "36")
                            .param("minMinutesPct", "20")
                            .param("sortBy", sort)
                            .param("limit", "10"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.recommendations", not(empty())));
        }
    }

    @Test
    void shouldSupportRealPaginationExpandedSerieCRegional2026AndLastDataSyncDate() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. Real pagination: page=0 vs page=1 must not overlap playerIds, with coherent totalMatched, hasMore & lastDataSyncDate
        MvcResult page0Res = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("limit", "20")
                        .param("page", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.totalMatched", greaterThan(40)))
                .andExpect(jsonPath("$.hasMore").value(true))
                .andExpect(jsonPath("$.lastDataSyncDate").value("2026-12-17"))
                .andExpect(jsonPath("$.intentCounts.regional2026", greaterThan(0)))
                .andExpect(jsonPath("$.intentCounts.southAmerica", greaterThan(0)))
                .andExpect(jsonPath("$.recommendations", hasSize(20)))
                .andReturn();

        MvcResult page1Res = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("limit", "20")
                        .param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.lastDataSyncDate").value("2026-12-17"))
                .andExpect(jsonPath("$.recommendations", hasSize(20)))
                .andReturn();

        JsonNode page0Json = objectMapper.readTree(page0Res.getResponse().getContentAsString());
        JsonNode page1Json = objectMapper.readTree(page1Res.getResponse().getContentAsString());
        assertThat(page1Json.get("totalMatched").asInt()).isEqualTo(page0Json.get("totalMatched").asInt());

        java.util.Set<Long> page0Ids = new java.util.HashSet<>();
        for (JsonNode rec : page0Json.get("recommendations")) {
            page0Ids.add(rec.get("playerId").asLong());
        }
        assertThat(page0Ids).hasSize(20);
        for (JsonNode rec : page1Json.get("recommendations")) {
            assertThat(page0Ids).doesNotContain(rec.get("playerId").asLong());
        }

        // Beyond last page -> empty recommendations and hasMore=false
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "ALL")
                        .param("limit", "20")
                        .param("page", "500"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", empty()))
                .andExpect(jsonPath("$.hasMore").value(false));

        // 2. Expanded SERIE_C_STANDOUT (V15 expands beyond > 100 evaluated real athletes)
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_C_STANDOUT")
                        .param("maxAge", "40")
                        .param("minMinutesPct", "0")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCandidatesEvaluated", greaterThan(100)))
                .andExpect(jsonPath("$.totalMatched", greaterThan(100)))
                .andExpect(jsonPath("$.hasMore").value(true));

        // 3. REGIONAL_2026 (Paulistão / Carioca 2026 real athletes, tier 3, 2026, OFFICIAL)
        MvcResult regionalRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "REGIONAL_2026")
                        .param("maxAge", "36")
                        .param("minMinutesPct", "0")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCandidatesEvaluated", greaterThan(0)))
                .andExpect(jsonPath("$.totalMatched", greaterThan(0)))
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        for (JsonNode rec : objectMapper.readTree(regionalRes.getResponse().getContentAsString()).get("recommendations")) {
            assertThat(rec.get("competitionTier").asInt()).isEqualTo(3);
            assertThat(rec.get("seasonYear").asInt()).isEqualTo(2026);
            assertThat(rec.get("dataConfidence").asText()).isEqualTo("OFFICIAL");
            assertThat(rec.get("dataSource").asText()).isEqualTo("API-Football v3");
            assertThat(rec.get("salaryTierEstimate").isNull()).isTrue();
            assertThat(rec.get("contractUntil").isNull()).isTrue();
            assertThat(rec.get("opportunityTag").asText()).endsWith(" 2026");
        }
    }

    @Test
    void shouldFilterRecentlyTransferredPlayersAndExposeTransferMetadataAndRiskAlert() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. Default browsing (without search or hideRecentlyTransferred) hides recently transferred players
        MvcResult browseRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        for (JsonNode rec : objectMapper.readTree(browseRes.getResponse().getContentAsString()).get("recommendations")) {
            assertThat(rec.get("recentlyTransferred").asBoolean()).isFalse();
        }

        // 2. Explicit hideRecentlyTransferred=true hides Zé Ricardo (confirmed Chapecoense signing on 2026-12-14)
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("search", "Zé Ricardo")
                        .param("hideRecentlyTransferred", "true")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations[?(@.name == 'Zé Ricardo')]", empty()));

        // 3. Explicit hideRecentlyTransferred=false exposes Zé Ricardo with recentlyTransferred=true, club, date, and riskAlert
        MvcResult shownRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("search", "Zé Ricardo")
                        .param("hideRecentlyTransferred", "false")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations[?(@.name == 'Zé Ricardo')].recentlyTransferred", contains(true)))
                .andExpect(jsonPath("$.recommendations[?(@.name == 'Zé Ricardo')].lastTransferClub", contains("Chapecoense")))
                .andExpect(jsonPath("$.recommendations[?(@.name == 'Zé Ricardo')].lastTransferDate", contains("2026-12-14")))
                .andReturn();

        JsonNode zeRicardo = null;
        for (JsonNode rec : objectMapper.readTree(shownRes.getResponse().getContentAsString()).get("recommendations")) {
            if ("Zé Ricardo".equals(rec.get("name").asText())) {
                zeRicardo = rec;
                break;
            }
        }
        assertThat(zeRicardo).isNotNull();
        assertThat(zeRicardo.get("lastTransferNote").asText()).contains("Imprensa Dez/2026");
        assertThat(zeRicardo.get("breakdown").get("riskAlerts").toString())
                .contains("Recém-contratado por Chapecoense");

        // 4. Searching by name without passing hideRecentlyTransferred defaults to showing the player transparently
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("search", "Zé Ricardo")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations[?(@.name == 'Zé Ricardo')].recentlyTransferred", contains(true)));
    }

    @Test
    void shouldSupportSouthAmericaMarketScopeAndExposeRealSouthAmericanAthletes() throws Exception {
        long santaClubId = getFocusClubId();

        MvcResult saRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SOUTH_AMERICA")
                        .param("maxAge", "36")
                        .param("minMinutesPct", "0")
                        .param("limit", "30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lastDataSyncDate").value("2026-12-17"))
                .andExpect(jsonPath("$.totalCandidatesEvaluated", greaterThan(150)))
                .andExpect(jsonPath("$.totalMatched", greaterThan(100)))
                .andExpect(jsonPath("$.intentCounts.southAmerica", greaterThan(150)))
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        JsonNode recommendations = objectMapper.readTree(saRes.getResponse().getContentAsString()).get("recommendations");
        for (JsonNode rec : recommendations) {
            assertThat(rec.get("competitionTier").asInt()).isEqualTo(3);
            assertThat(rec.get("dataConfidence").asText()).isEqualTo("OFFICIAL");
            assertThat(rec.get("dataSource").asText()).isEqualTo("API-Football v3");
            assertThat(rec.get("marketRealism").asText()).isEqualTo("REALISTIC");
            assertThat(rec.get("salaryTierEstimate").isNull()).isTrue();
            assertThat(rec.get("contractUntil").isNull()).isTrue();
            assertThat(rec.get("opportunityTag").asText()).matches("^(Argentina B|Uruguai|Paraguai) (2025|2026)$");
        }
    }

    @Test
    void shouldExposeRealMedicalInjuriesFromV18AndEmitRiskAlertWhenAtLeastTwoRecords() throws Exception {
        long santaClubId = getFocusClubId();

        MvcResult res = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_A_LOAN")
                        .param("realisticOnly", "false")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        JsonNode recommendations = objectMapper.readTree(res.getResponse().getContentAsString()).get("recommendations");
        int withInjuries = 0;
        int withAtLeastTwo = 0;

        for (JsonNode rec : recommendations) {
            int count = rec.get("injuryCountRecent").asInt();
            if (count > 0) {
                withInjuries++;
                assertThat(rec.get("lastInjuryDate").asText()).matches("^\\d{4}-\\d{2}-\\d{2}$");
                assertThat(rec.get("lastInjuryReason").asText()).isNotBlank();
            }
            if (count >= 2) {
                withAtLeastTwo++;
                assertThat(rec.get("breakdown").get("riskAlerts").toString())
                        .contains("Histórico recente de DM: " + count + " registros na API-Football");
            }
        }

        assertThat(withInjuries).isGreaterThan(0);
        assertThat(withAtLeastTwo).isGreaterThan(0);
    }

    @Test
    void shouldPersistValidHttpsVideoUrlInShortlistAndCompareAndRejectUnsafeUrls() throws Exception {
        String token = registerAndGetToken("Analista Video", "video-scout", "SenhaVideo123");
        long santaClubId = getFocusClubId();

        JsonNode squad = objectMapper.readTree(
                mockMvc.perform(get("/api/v1/clubs/{id}/squad-analysis", santaClubId))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );
        long santaNeedId = squad.get("configuredNeeds").get(0).get("id").asLong();

        MvcResult recRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("limit", "1"))
                .andExpect(status().isOk())
                .andReturn();
        long candidateId = objectMapper.readTree(recRes.getResponse().getContentAsString())
                .get("recommendations").get(0).get("playerId").asLong();

        String validUrl = "https://youtube.com/watch?v=scout123";

        // 1. Save valid https:// videoUrl
        MvcResult savedRes = mockMvc.perform(put("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clubNeedId": %d,
                                  "playerId": %d,
                                  "status": "WATCHING",
                                  "analystNotes": "Compacto analisado",
                                  "videoUrl": "%s"
                                }
                                """.formatted(santaNeedId, candidateId, validUrl)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoUrl").value(validUrl))
                .andReturn();
        long shortlistId = objectMapper.readTree(savedRes.getResponse().getContentAsString()).get("id").asLong();

        // 2. Verify videoUrl appears in shortlist listing
        mockMvc.perform(get("/api/v1/scouting/shortlists")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].videoUrl").value(validUrl));

        // 3. Verify existingVideoUrl appears in /compare for authenticated user
        mockMvc.perform(get("/api/v1/players/{playerId}/compare", candidateId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.existingVideoUrl").value(validUrl));

        // 4. Reject unsafe URLs (XSS / non-HTTPS) with 400 Bad Request
        for (String unsafeUrl : java.util.List.of(
                "javascript:alert(1)",
                "http://insecure.example",
                "data:text/html,<script>alert(1)</script>"
        )) {
            mockMvc.perform(put("/api/v1/scouting/shortlists")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "clubNeedId": %d,
                                      "playerId": %d,
                                      "status": "WATCHING",
                                      "videoUrl": "%s"
                                    }
                                    """.formatted(santaNeedId, candidateId, unsafeUrl)))
                    .andExpect(status().isBadRequest());
        }

        // Cleanup
        mockMvc.perform(delete("/api/v1/scouting/shortlists/{id}", shortlistId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("clubId", String.valueOf(santaClubId)))
                .andExpect(status().isNoContent());
    }

    @Test
    void shouldBlockEliteClubPlayersInStateLeaguesAndEnforceStrictStarterBadge() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. Elite Série A club stars playing in Paulistão/Carioca (tier 3) MUST be blocked when realisticOnly=true
        for (String eliteName : java.util.List.of(
                "Pedro", "Samuel Lino", "Gabriel Barbosa", "Canobbio", "Vitor Roque", "Rollheiser"
        )) {
            MvcResult res = mockMvc.perform(get("/api/v1/scouting/recommendations")
                            .param("clubId", String.valueOf(santaClubId))
                            .param("search", eliteName)
                            .param("realisticOnly", "true")
                            .param("maxAge", "40")
                            .param("minMinutesPct", "0")
                            .param("limit", "20"))
                    .andExpect(status().isOk())
                    .andReturn();
            JsonNode recs = objectMapper.readTree(res.getResponse().getContentAsString()).get("recommendations");
            for (JsonNode rec : recs) {
                String club = rec.path("currentClubName").asText().toLowerCase();
                assertThat(club).doesNotContain("flamengo", "santos", "fluminense", "palmeiras");
            }
        }

        // 2. Strict STARTER badge: no player with fitScore < 76.0 can be labeled STARTER
        MvcResult ataRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("position", "ATA")
                        .param("realisticOnly", "true")
                        .param("maxAge", "35")
                        .param("minMinutesPct", "0")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();
        for (JsonNode rec : objectMapper.readTree(ataRes.getResponse().getContentAsString()).get("recommendations")) {
            if ("STARTER".equals(rec.get("squadRoleTag").asText())) {
                assertThat(rec.get("fitScore").asDouble()).isGreaterThanOrEqualTo(76.0);
                assertThat(rec.get("minutesPct").asDouble()).isGreaterThanOrEqualTo(55.0);
            }
            String comp = rec.get("competitionName").asText().toLowerCase();
            if (comp.contains("paulist") || comp.contains("carioca")) {
                assertThat(rec.get("breakdown").get("fitHeadline").asText()).doesNotContain("Série C");
            }
        }
    }

    @Test
    void shouldApplyProfessionalFitScoreCalibrationAndRaioX20Metrics() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. Validate Raio-X 2.0 fields (readyXiCount, youthCount, medicalAlertCount, weighted averageRating, 2-starter rule)
        mockMvc.perform(get("/api/v1/clubs/{id}/squad-analysis", santaClubId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.youthCount").value(6))
                .andExpect(jsonPath("$.medicalAlertCount", greaterThanOrEqualTo(0)))
                .andExpect(jsonPath("$.readyXiCount").value(5))
                .andExpect(jsonPath("$.averageRating").value(6.74))
                .andExpect(jsonPath("$.averageRatingSampleCount", greaterThan(0)))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'ZAG')].gapSeverity", contains("HIGH")))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'ZAG')].reliablePlayers", contains(1)))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'GOL')].gapSeverity", contains("LOW")))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'LAT')].gapSeverity", contains("MEDIUM")));

        // 2. Validate professional FitScore weights across BALANCED, WIN_NOW, YOUTH_UPSIDE
        MvcResult balRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("profile", "BALANCED")
                        .param("marketScope", "SOUTH_AMERICA")
                        .param("maxAge", "35")
                        .param("minMinutesPct", "0")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode balRecs = objectMapper.readTree(balRes.getResponse().getContentAsString()).get("recommendations");
        assertThat(balRecs).isNotEmpty();
        JsonNode balBd = balRecs.get(0).get("breakdown");
        assertThat(balBd.get("productionMaxWeight").asDouble()).isEqualTo(54.67);
        assertThat(balBd.get("minutesMaxWeight").asDouble()).isEqualTo(25.33);
        assertThat(balBd.get("ageMaxWeight").asDouble()).isEqualTo(20.0);

        MvcResult winRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("profile", "WIN_NOW")
                        .param("marketScope", "SERIE_B")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode winBd = objectMapper.readTree(winRes.getResponse().getContentAsString())
                .get("recommendations").get(0).get("breakdown");
        assertThat(winBd.get("productionMaxWeight").asDouble()).isEqualTo(65.0);
        assertThat(winBd.get("minutesMaxWeight").asDouble()).isEqualTo(30.0);
        assertThat(winBd.get("ageMaxWeight").asDouble()).isEqualTo(5.0);

        MvcResult youthRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("profile", "YOUTH_UPSIDE")
                        .param("marketScope", "SERIE_B")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode youthBd = objectMapper.readTree(youthRes.getResponse().getContentAsString())
                .get("recommendations").get(0).get("breakdown");
        assertThat(youthBd.get("productionMaxWeight").asDouble()).isEqualTo(45.0);
        assertThat(youthBd.get("minutesMaxWeight").asDouble()).isEqualTo(20.0);
        assertThat(youthBd.get("ageMaxWeight").asDouble()).isEqualTo(35.0);

        // 3. Real case I. Maggi vs E. Vera: player with better on-pitch production must not lose by 4 pts due to 86% vs 72% minutes
        MvcResult maggiRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("profile", "BALANCED")
                        .param("marketScope", "SOUTH_AMERICA")
                        .param("search", "I. Maggi")
                        .param("maxAge", "35")
                        .param("minMinutesPct", "0")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andReturn();
        MvcResult veraRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("profile", "BALANCED")
                        .param("marketScope", "SOUTH_AMERICA")
                        .param("search", "E. Vera")
                        .param("maxAge", "35")
                        .param("minMinutesPct", "0")
                        .param("limit", "10"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode maggi = null;
        for (JsonNode rec : objectMapper.readTree(maggiRes.getResponse().getContentAsString()).get("recommendations")) {
            if ("I. Maggi".equals(rec.get("name").asText())) {
                maggi = rec;
                break;
            }
        }
        JsonNode vera = null;
        for (JsonNode rec : objectMapper.readTree(veraRes.getResponse().getContentAsString()).get("recommendations")) {
            if ("E. Vera".equals(rec.get("name").asText())) {
                vera = rec;
                break;
            }
        }
        assertThat(maggi).as("I. Maggi must be present in SOUTH_AMERICA radar").isNotNull();
        assertThat(vera).as("E. Vera must be present in SOUTH_AMERICA radar").isNotNull();

        double maggiFit = maggi.get("fitScore").asDouble();
        double veraFit = vera.get("fitScore").asDouble();
        double maggiProd = maggi.get("breakdown").get("productionScore").asDouble();
        double veraProd = vera.get("breakdown").get("productionScore").asDouble();
        double maggiMin = maggi.get("breakdown").get("minutesScore").asDouble();
        double veraMin = vera.get("breakdown").get("minutesScore").asDouble();

        // Minutes gap between two >70% starters must be small (< 2.0 pts), and E. Vera (higher on-pitch production) outranks I. Maggi
        assertThat(Math.abs(maggiMin - veraMin)).isLessThan(2.0);
        assertThat(veraProd).isGreaterThan(maggiProd);
        assertThat(veraFit).isGreaterThan(maggiFit);
    }

    @Test
    void shouldExposeAvailableClubsAndFilterByCurrentClubMinAgeMaxAgeAndHealthyOnly() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. availableClubs is non-empty, deduplicated, alphabetically sorted, and excludes target club
        MvcResult baseRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableClubs", not(empty())))
                .andReturn();

        JsonNode baseJson = objectMapper.readTree(baseRes.getResponse().getContentAsString());
        java.util.List<String> availableClubs = new java.util.ArrayList<>();
        for (JsonNode clubNode : baseJson.get("availableClubs")) {
            availableClubs.add(clubNode.asText());
        }
        assertThat(availableClubs)
                .isNotEmpty()
                .doesNotHaveDuplicates()
                .noneMatch(c -> c.equalsIgnoreCase("Santa Cruz FC"));

        java.util.List<String> normalizedClubOrder = availableClubs.stream()
                .map(c -> java.text.Normalizer.normalize(c, java.text.Normalizer.Form.NFD)
                        .replaceAll("\\p{M}+", "")
                        .toLowerCase(java.util.Locale.ROOT))
                .toList();
        assertThat(normalizedClubOrder).isSorted();

        String targetFilterClub = baseJson.get("recommendations").get(0).get("currentClubName").asText();
        assertThat(availableClubs).contains(targetFilterClub);

        // 2. Filter by currentClubName (case-insensitive + trim) while preserving full availableClubs list for dropdown switching
        MvcResult clubFilteredRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("currentClubName", "  " + targetFilterClub.toLowerCase(java.util.Locale.ROOT) + "  ")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andExpect(jsonPath("$.availableClubs", hasSize(availableClubs.size())))
                .andReturn();

        JsonNode clubFilteredRecs = objectMapper.readTree(clubFilteredRes.getResponse().getContentAsString())
                .get("recommendations");
        for (JsonNode rec : clubFilteredRecs) {
            assertThat(rec.get("currentClubName").asText().trim()).isEqualToIgnoringCase(targetFilterClub);
        }

        // 3. Filter by minAge and maxAge (24-28 range and 29+ range)
        MvcResult age24To28Res = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("minAge", "24")
                        .param("maxAge", "28")
                        .param("minMinutesPct", "0")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        for (JsonNode rec : objectMapper.readTree(age24To28Res.getResponse().getContentAsString()).get("recommendations")) {
            assertThat(rec.get("age").isNull()).isFalse();
            assertThat(rec.get("age").asInt()).isBetween(24, 28);
        }

        MvcResult age29PlusRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_B")
                        .param("minAge", "29")
                        .param("maxAge", "45")
                        .param("minMinutesPct", "0")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        boolean foundAtLeast30 = false;
        for (JsonNode rec : objectMapper.readTree(age29PlusRes.getResponse().getContentAsString()).get("recommendations")) {
            assertThat(rec.get("age").isNull()).isFalse();
            int age = rec.get("age").asInt();
            assertThat(age).isBetween(29, 45);
            if (age >= 30) {
                foundAtLeast30 = true;
            }
        }
        assertThat(foundAtLeast30).isTrue();

        // 4. Filter by healthyOnly=true hides all players with injuryCountRecent >= 2
        MvcResult unFilteredHealthRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_A_LOAN")
                        .param("realisticOnly", "false")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andReturn();
        int alertsBefore = 0;
        for (JsonNode rec : objectMapper.readTree(unFilteredHealthRes.getResponse().getContentAsString()).get("recommendations")) {
            if (rec.get("injuryCountRecent").asInt() >= 2) {
                alertsBefore++;
            }
        }
        assertThat(alertsBefore).isGreaterThan(0);

        MvcResult healthyRes = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("marketScope", "SERIE_A_LOAN")
                        .param("realisticOnly", "false")
                        .param("healthyOnly", "true")
                        .param("minMinutesPct", "0")
                        .param("maxAge", "45")
                        .param("limit", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations", not(empty())))
                .andReturn();

        for (JsonNode rec : objectMapper.readTree(healthyRes.getResponse().getContentAsString()).get("recommendations")) {
            assertThat(rec.get("injuryCountRecent").asInt()).isLessThan(2);
        }

        // 5. Validation bounds for minAge (< 16 or > 45) and currentClubName (> 100 chars)
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("minAge", "15"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("minAge", "46"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", String.valueOf(santaClubId))
                        .param("currentClubName", "C".repeat(101)))
                .andExpect(status().isBadRequest());
    }
}
