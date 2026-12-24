package com.scoutcoral.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.scoutcoral.domain.Position;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.security.rate-limit.enabled=false")
class PositionDiagnosisControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private static final Map<Position, List<String>> EXPECTED_KPI_KEYS = Map.of(
            Position.GOL, List.of("avgRating", "savesPer90", "goalsConcededPer90", "passAccuracy"),
            Position.ZAG, List.of("avgRating", "duelsWonPct", "defActionsPer90", "passAccuracy"),
            Position.LAT, List.of("avgRating", "defActionsPer90", "keyPassesPer90", "duelsWonPct"),
            Position.VOL, List.of("avgRating", "duelsWonPct", "defActionsPer90", "passAccuracy"),
            Position.MEI, List.of("avgRating", "keyPassesPer90", "passAccuracy", "goalInvolvementsPer90"),
            Position.PON, List.of("avgRating", "dribblesPer90", "keyPassesPer90", "shotsOnTargetPer90"),
            Position.ATA, List.of("avgRating", "goalsPer90", "shotsOnTargetPer90", "duelsWonPct")
    );

    private long getFocusClubId() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/v1/clubs/focus"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    @ParameterizedTest
    @EnumSource(Position.class)
    void shouldReturn200ForAllSevenPositionsWithSpecificKpisCompetitiveContextAndZeroInventedZeros(
            Position position
    ) throws Exception {
        long santaClubId = getFocusClubId();

        MvcResult res = mockMvc.perform(get("/api/v1/clubs/{clubId}/positions/{pos}/diagnosis", santaClubId, position.name()))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.club.shortName").value("STA"))
                .andExpect(jsonPath("$.position").value(position.name()))
                .andExpect(jsonPath("$.positionLabel").value(position.getLabelPt()))
                .andExpect(jsonPath("$.sportQuality.minimumMinutesThreshold").value(450))
                .andExpect(jsonPath("$.sportQuality.metrics", hasSize(4)))
                .andExpect(jsonPath("$.dataReliability.currentSeasonYear").value(2026))
                .andExpect(jsonPath("$.dataReliability.prevSeasonYear").value(2025))
                .andExpect(jsonPath("$.suggestedNeed.position").value(position.name()))
                .andExpect(jsonPath("$.suggestedNeed.maxAge").value(30))
                .andReturn();

        JsonNode root = objectMapper.readTree(res.getResponse().getContentAsString());
        List<String> expectedKeys = EXPECTED_KPI_KEYS.get(position);

        List<String> sectorMetricKeys = new ArrayList<>();
        for (JsonNode m : root.get("sportQuality").get("metrics")) {
            sectorMetricKeys.add(m.get("key").asText());
        }
        assertThat(sectorMetricKeys).containsExactlyElementsOf(expectedKeys);

        JsonNode players = root.get("players");
        assertThat(players.size()).isGreaterThan(0);

        for (JsonNode p : players) {
            assertThat(p.get("competitionName").asText()).isEqualTo("Brasileirão Série B");
            assertThat(p.get("seasonYear").asInt()).isEqualTo(2027);
            assertThat(p.get("contractUntil").isNull()).isTrue();
            assertThat(p.get("contractDisplayLabel").asText()).isEqualTo("Contrato não informado");

            List<String> playerMetricKeys = new ArrayList<>();
            for (JsonNode m : p.get("metrics")) {
                playerMetricKeys.add(m.get("key").asText());
            }
            assertThat(playerMetricKeys).containsExactlyElementsOf(expectedKeys);

            // Strict integrity: players without official stats must NEVER have 0.00 in any metric
            if (!p.get("hasOfficialStats").asBoolean()) {
                assertThat(p.get("totalMinutes").isNull()).isTrue();
                assertThat(p.get("minutesPct").isNull()).isTrue();
                assertThat(p.get("avgRating").isNull()).isTrue();
                for (JsonNode m : p.get("metrics")) {
                    assertThat(m.get("value").isNull())
                            .as("Player %s without official stats must keep metric %s as null",
                                    p.get("name").asText(), m.get("key").asText())
                            .isTrue();
                    assertThat(m.get("tier").asText()).isEqualTo("UNAVAILABLE");
                }
            }
        }
    }

    @Test
    void shouldExposeRealSantaCruzZagDiagnosisAndV22RicardoGracaVersatilityInLat() throws Exception {
        long santaClubId = getFocusClubId();

        // 1. ZAG: 4 primary players (Ricardo Silva, Ricardo Graça with secondaryPosition=LAT, William Alves, Luciano Bico)
        MvcResult zagRes = mockMvc.perform(get("/api/v1/clubs/{clubId}/positions/ZAG/diagnosis", santaClubId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overallSeverity").value("HIGH"))
                .andExpect(jsonPath("$.quantitativeCoverage.idealCount").value(4))
                .andExpect(jsonPath("$.quantitativeCoverage.totalPrimaryPlayers").value(4))
                .andExpect(jsonPath("$.quantitativeCoverage.professionalCount").value(3))
                .andExpect(jsonPath("$.quantitativeCoverage.youthCount").value(1))
                .andExpect(jsonPath("$.quantitativeCoverage.hasGap").value(false))
                .andExpect(jsonPath("$.depthHierarchy.requiredStarters").value(2))
                .andExpect(jsonPath("$.depthHierarchy.starterCount").value(1))
                .andExpect(jsonPath("$.depthHierarchy.hasGap").value(true))
                .andExpect(jsonPath("$.players", hasSize(4)))
                .andReturn();

        JsonNode zagRoot = objectMapper.readTree(zagRes.getResponse().getContentAsString());
        Map<String, JsonNode> zagByName = new HashMap<>();
        for (JsonNode p : zagRoot.get("players")) {
            zagByName.put(p.get("name").asText(), p);
        }

        JsonNode silva = zagByName.get("Ricardo Silva");
        assertThat(silva.get("hierarchyRole").asText()).isEqualTo("STARTER");
        assertThat(silva.get("hasValidTechnicalSample").asBoolean()).isTrue();
        assertThat(silva.get("avgRating").asDouble()).isEqualTo(6.92);

        JsonNode graca = zagByName.get("Ricardo Graça");
        assertThat(graca.get("secondaryPosition").asText()).isEqualTo("LAT");
        assertThat(graca.get("hierarchyRole").asText()).isEqualTo("ROTATION");
        assertThat(graca.get("totalMinutes").asInt()).isEqualTo(747);
        for (JsonNode m : graca.get("metrics")) {
            assertThat(m.get("value").isNull()).isTrue();
        }

        // 2. LAT: V22 makes Ricardo Graça appear in versatileCoverPlayers without inflating totalPrimaryPlayers (6 LATs: 4 pros + 2 U-20)
        MvcResult latRes = mockMvc.perform(get("/api/v1/clubs/{clubId}/positions/LAT/diagnosis", santaClubId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quantitativeCoverage.idealCount").value(4))
                .andExpect(jsonPath("$.quantitativeCoverage.totalPrimaryPlayers").value(6))
                .andExpect(jsonPath("$.quantitativeCoverage.versatileCoverCount").value(1))
                .andExpect(jsonPath("$.versatileCoverPlayers", hasSize(1)))
                .andExpect(jsonPath("$.versatileCoverPlayers[0].name").value("Ricardo Graça"))
                .andExpect(jsonPath("$.versatileCoverPlayers[0].primaryPosition").value("ZAG"))
                .andReturn();

        JsonNode latRoot = objectMapper.readTree(latRes.getResponse().getContentAsString());
        assertThat(latRoot.get("versatileCoverPlayers").get(0).get("totalMinutes").asInt()).isEqualTo(747);
    }

    @Test
    void shouldReturn400ProblemDetailForInvalidPositionEnumWithoutLeakingInternals() throws Exception {
        long santaClubId = getFocusClubId();

        String invalidBody = mockMvc.perform(get("/api/v1/clubs/{clubId}/positions/INVALID/diagnosis", santaClubId))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Parâmetro inválido"))
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertThat(invalidBody).doesNotContain("com.scoutcoral");
        assertThat(invalidBody).doesNotContain("java.lang");
        assertThat(invalidBody).doesNotContain("org.springframework");
    }

    @Test
    void shouldReturn404NotFoundWhenClubDoesNotExist() throws Exception {
        mockMvc.perform(get("/api/v1/clubs/999999/positions/ATA/diagnosis"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Recurso não encontrado"));
    }
}
