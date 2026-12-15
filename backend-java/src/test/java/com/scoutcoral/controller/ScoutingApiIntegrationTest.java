package com.scoutcoral.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ScoutingApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void shouldAnalyzeSantaCruzSquadAndDetectVolGapAsHigh() throws Exception {
        mockMvc.perform(get("/api/v1/clubs/1/squad-analysis"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.club.shortName").value("STA"))
                .andExpect(jsonPath("$.squadSize").value(15))
                .andExpect(jsonPath("$.positionGaps", hasSize(7)))
                .andExpect(jsonPath("$.positionGaps[?(@.position == 'VOL')].gapSeverity", contains("HIGH")))
                .andExpect(jsonPath("$.configuredNeeds", hasSize(greaterThanOrEqualTo(4))));
    }

    @Test
    void shouldReturnRankedMarketCandidatesForSantaCruzLatNeed() throws Exception {
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", "1")
                        .param("position", "LAT")
                        .param("maxSalaryTier", "2")
                        .param("maxAge", "28"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetClub.shortName").value("STA"))
                .andExpect(jsonPath("$.recommendations", hasSize(greaterThanOrEqualTo(2))))
                .andExpect(jsonPath("$.recommendations[0].fitScore", greaterThan(70.0)))
                .andExpect(jsonPath("$.recommendations[0].currentClubShortName", not(equalTo("STA"))));
    }

    @Test
    void shouldEnforceHardFilterForMaxAgeInRecommendations() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", "1")
                        .param("maxAge", "25")
                        .param("maxSalaryTier", "5")
                        .param("minMinutesPct", "0"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        JsonNode recs = root.get("recommendations");
        assertThat(recs.isArray()).isTrue();
        assertThat(recs.size()).isGreaterThan(0);
        for (JsonNode rec : recs) {
            assertThat(rec.get("age").asInt()).isLessThanOrEqualTo(25);
        }
    }

    @Test
    void shouldFilterRecommendationsByPreferredFoot() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", "1")
                        .param("preferredFoot", "LEFT")
                        .param("maxSalaryTier", "5")
                        .param("maxAge", "40")
                        .param("minMinutesPct", "0"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode recs = objectMapper.readTree(result.getResponse().getContentAsString()).get("recommendations");
        assertThat(recs.size()).isGreaterThan(0);
        for (JsonNode rec : recs) {
            assertThat(rec.get("preferredFoot").asText()).isIn("LEFT", "BOTH");
        }
    }

    @Test
    void shouldCompareCandidateAgainstSantaCruzIncumbentsAndUpsertAndDeleteShortlist() throws Exception {
        // Candidate id 16 is Igor Cariús Jr. (LAT) in seeded MVP dataset
        mockMvc.perform(get("/api/v1/players/16/compare")
                        .param("clubId", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.candidate.primaryPosition").value("LAT"))
                .andExpect(jsonPath("$.incumbentPlayersInPosition", hasSize(greaterThanOrEqualTo(2))));

        MvcResult upsertResult = mockMvc.perform(put("/api/v1/scouting/shortlists")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clubNeedId": 1,
                                  "playerId": 16,
                                  "status": "WATCHING",
                                  "analystNotes": "Ótima minutagem no Retrô, monitorar pré-contrato."
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WATCHING"))
                .andExpect(jsonPath("$.fitScore", greaterThan(60.0)))
                .andReturn();

        long shortlistId = objectMapper.readTree(upsertResult.getResponse().getContentAsString())
                .get("id").asLong();

        // Compare should now return existingAnalystNotes
        mockMvc.perform(get("/api/v1/players/16/compare")
                        .param("clubId", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.existingAnalystNotes").value("Ótima minutagem no Retrô, monitorar pré-contrato."));

        // Anti-IDOR: deleting with wrong clubId returns 404
        mockMvc.perform(delete("/api/v1/scouting/shortlists/{id}", shortlistId)
                        .param("clubId", "2"))
                .andExpect(status().isNotFound());

        // Deleting with correct clubId returns 204
        mockMvc.perform(delete("/api/v1/scouting/shortlists/{id}", shortlistId)
                        .param("clubId", "1"))
                .andExpect(status().isNoContent());

        // Deleting again returns 404
        mockMvc.perform(delete("/api/v1/scouting/shortlists/{id}", shortlistId)
                        .param("clubId", "1"))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldRejectOwnClubPlayerInShortlistWith422() throws Exception {
        // Player id 6 is Thiago Ennes (LAT at Santa Cruz FC, clubId 1)
        mockMvc.perform(put("/api/v1/scouting/shortlists")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clubNeedId": 1,
                                  "playerId": 6,
                                  "status": "WATCHING",
                                  "analystNotes": "Tentativa inválida"
                                }
                                """))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.title").value("Regra de negócio violada"))
                .andExpect(jsonPath("$.detail").value("Não é possível adicionar um atleta do próprio elenco na shortlist de mercado."));
    }

    @Test
    void shouldExcludeSelfFromIncumbentsWhenComparingOwnSquadPlayer() throws Exception {
        // Player id 6 is Thiago Ennes (LAT at Santa Cruz FC, clubId 1)
        MvcResult result = mockMvc.perform(get("/api/v1/players/6/compare")
                        .param("clubId", "1"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode incumbents = objectMapper.readTree(result.getResponse().getContentAsString())
                .get("incumbentPlayersInPosition");
        for (JsonNode incumbent : incumbents) {
            assertThat(incumbent.get("playerId").asLong()).isNotEqualTo(6L);
        }
    }

    @Test
    void shouldCreateUpdateDeleteClubNeedAndEnforceAntiIdor() throws Exception {
        MvcResult created = mockMvc.perform(post("/api/v1/clubs/2/needs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "position": "ZAG",
                                  "priority": "MEDIUM",
                                  "minMinutesPct": 50.0,
                                  "maxAge": 28,
                                  "maxSalaryTier": 2,
                                  "notes": "Zagueiro canhoto para compor elenco"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.clubId").value(2))
                .andExpect(jsonPath("$.position").value("ZAG"))
                .andReturn();

        long needId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        // Anti-IDOR PUT: club 1 tries to edit club 2's need -> 404
        mockMvc.perform(put("/api/v1/clubs/1/needs/{needId}", needId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "position": "ATA",
                                  "priority": "HIGH",
                                  "minMinutesPct": 60.0,
                                  "maxAge": 26,
                                  "maxSalaryTier": 3,
                                  "notes": "Alteração indevida"
                                }
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Carência não encontrada para o clube informado."));

        // Anti-IDOR DELETE: club 1 tries to delete club 2's need -> 404
        mockMvc.perform(delete("/api/v1/clubs/1/needs/{needId}", needId))
                .andExpect(status().isNotFound());

        // Owner PUT succeeds
        mockMvc.perform(put("/api/v1/clubs/2/needs/{needId}", needId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "position": "ZAG",
                                  "priority": "HIGH",
                                  "minMinutesPct": 65.0,
                                  "maxAge": 27,
                                  "maxSalaryTier": 2,
                                  "notes": "Prioridade elevada após lesão"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.priority").value("HIGH"))
                .andExpect(jsonPath("$.maxAge").value(27));

        // Owner DELETE succeeds
        mockMvc.perform(delete("/api/v1/clubs/2/needs/{needId}", needId))
                .andExpect(status().isNoContent());

        // Subsequent DELETE returns 404
        mockMvc.perform(delete("/api/v1/clubs/2/needs/{needId}", needId))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldValidateQueryAndBodyParametersWithoutLeakingInternalClassNames() throws Exception {
        String[] bodies = new String[]{
                mockMvc.perform(get("/api/v1/scouting/recommendations")
                                .param("clubId", "1")
                                .param("maxAge", "5"))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.detail").value("Parâmetros de consulta inválidos."))
                        .andReturn().getResponse().getContentAsString(),

                mockMvc.perform(get("/api/v1/scouting/recommendations")
                                .param("clubId", "1")
                                .param("minMinutesPct", "-10"))
                        .andExpect(status().isBadRequest())
                        .andReturn().getResponse().getContentAsString(),

                mockMvc.perform(get("/api/v1/scouting/recommendations")
                                .param("clubId", "1")
                                .param("limit", "500"))
                        .andExpect(status().isBadRequest())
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
    void shouldRejectDeleteShortlistWithoutClubIdWith400() throws Exception {
        mockMvc.perform(delete("/api/v1/scouting/shortlists/1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Parâmetro obrigatório ausente"))
                .andExpect(jsonPath("$.detail").value("Parâmetro obrigatório ausente: clubId"))
                .andExpect(jsonPath("$.type").value("https://scoutcoral.dev/errors/missing-parameter"));
    }

    @Test
    void shouldCascadeDeleteShortlistEntriesWhenDeletingClubNeed() throws Exception {
        MvcResult createdNeed = mockMvc.perform(post("/api/v1/clubs/2/needs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "position": "LAT",
                                  "priority": "HIGH",
                                  "minMinutesPct": 40.0,
                                  "maxAge": 30,
                                  "maxSalaryTier": 3,
                                  "notes": "Carência para teste de exclusão em cascata"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();

        long needId = objectMapper.readTree(createdNeed.getResponse().getContentAsString())
                .get("id").asLong();

        // Player id 6 is Thiago Ennes (Santa Cruz FC, clubId 1), valid market candidate for clubId 2
        MvcResult createdShortlist = mockMvc.perform(put("/api/v1/scouting/shortlists")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clubNeedId": %d,
                                  "playerId": 6,
                                  "status": "WATCHING",
                                  "analystNotes": "Item filho para validar exclusão em cascata"
                                }
                                """.formatted(needId)))
                .andExpect(status().isOk())
                .andReturn();

        long shortlistId = objectMapper.readTree(createdShortlist.getResponse().getContentAsString())
                .get("id").asLong();

        // Deleting parent club need must cleanly cascade-delete child shortlist entry with 204
        mockMvc.perform(delete("/api/v1/clubs/2/needs/{needId}", needId))
                .andExpect(status().isNoContent());

        // Child shortlist entry must no longer exist
        mockMvc.perform(delete("/api/v1/scouting/shortlists/{id}", shortlistId)
                        .param("clubId", "2"))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldReturnProblemDetailWhenClubDoesNotExist() throws Exception {
        mockMvc.perform(get("/api/v1/clubs/9999/squad-analysis"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Recurso não encontrado"));
    }

    @Test
    void shouldSupportYouthUpsideProfileAndExposeRoleTagDeltasAndRiskAlerts() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", "1")
                        .param("profile", "YOUTH_UPSIDE")
                        .param("maxSalaryTier", "4")
                        .param("maxAge", "30")
                        .param("minMinutesPct", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile").value("YOUTH_UPSIDE"))
                .andExpect(jsonPath("$.recommendations", hasSize(greaterThan(0))))
                .andExpect(jsonPath("$.recommendations[0].breakdown.profile").value("YOUTH_UPSIDE"))
                .andExpect(jsonPath("$.recommendations[0].breakdown.ageMaxWeight").value(30.0))
                .andExpect(jsonPath("$.recommendations[0].squadRoleTag", is(in(new String[]{"STARTER", "CONTENDER", "DEPTH"}))))
                .andExpect(jsonPath("$.recommendations[0].breakdown.riskAlerts").isArray())
                .andReturn();

        JsonNode recs = objectMapper.readTree(result.getResponse().getContentAsString()).get("recommendations");
        for (JsonNode rec : recs) {
            JsonNode b = rec.get("breakdown");
            double sum = Math.round((b.get("minutesScore").asDouble()
                    + b.get("productionScore").asDouble()
                    + b.get("ageScore").asDouble()
                    + b.get("availabilityScore").asDouble()
                    + b.get("budgetFitScore").asDouble()
                    + b.get("squadFitAdjustment").asDouble()) * 100.0) / 100.0;
            double clamped = Math.max(0.0, Math.min(100.0, sum));
            assertThat(rec.get("fitScore").asDouble()).isEqualTo(clamped);
        }
    }

    @Test
    void shouldFilterPreContractOnlyAndCompetitionName() throws Exception {
        MvcResult preContractResult = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", "1")
                        .param("preContractOnly", "true")
                        .param("maxSalaryTier", "5")
                        .param("maxAge", "40")
                        .param("minMinutesPct", "0"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode preContractRecs = objectMapper.readTree(preContractResult.getResponse().getContentAsString())
                .get("recommendations");
        assertThat(preContractRecs.size()).isGreaterThan(0);
        for (JsonNode rec : preContractRecs) {
            assertThat(rec.get("preContractEligible").asBoolean()).isTrue();
        }

        MvcResult compResult = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", "1")
                        .param("competitionName", "Série B")
                        .param("maxSalaryTier", "5")
                        .param("maxAge", "40")
                        .param("minMinutesPct", "0"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode compRecs = objectMapper.readTree(compResult.getResponse().getContentAsString())
                .get("recommendations");
        assertThat(compRecs.size()).isGreaterThan(0);
        for (JsonNode rec : compRecs) {
            assertThat(rec.get("competitionName").asText()).containsIgnoringCase("Série B");
        }
    }

    @Test
    void shouldSupportProfileInPlayerComparisonAndRejectInvalidProfileWithoutLeakage() throws Exception {
        mockMvc.perform(get("/api/v1/players/16/compare")
                        .param("clubId", "1")
                        .param("profile", "WIN_NOW"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.candidate.breakdown.profile").value("WIN_NOW"))
                .andExpect(jsonPath("$.candidate.breakdown.minutesMaxWeight").value(40.0))
                .andExpect(jsonPath("$.candidate.squadRoleTag").isNotEmpty())
                .andExpect(jsonPath("$.candidate.benchmarkPlayerName").isNotEmpty());

        String invalidProfileBody = mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", "1")
                        .param("profile", "INVALID"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Parâmetro inválido"))
                .andExpect(jsonPath("$.detail").value("Parâmetro inválido: profile"))
                .andReturn().getResponse().getContentAsString();

        assertThat(invalidProfileBody).doesNotContain("com.scoutcoral");
        assertThat(invalidProfileBody).doesNotContain("java.lang");
        assertThat(invalidProfileBody).doesNotContain("org.springframework");
    }
}
