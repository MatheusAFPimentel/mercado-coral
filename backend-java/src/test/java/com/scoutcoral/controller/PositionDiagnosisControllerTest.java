package com.scoutcoral.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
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

    private long getFocusClubId() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/v1/clubs/focus"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    @Test
    void shouldReturn200With5DimensionsAndRealSantaCruzDefendersForZagWithoutCoercingNullToZero() throws Exception {
        long santaClubId = getFocusClubId();

        MvcResult res = mockMvc.perform(get("/api/v1/clubs/{clubId}/positions/ZAG/diagnosis", santaClubId))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.club.shortName").value("STA"))
                .andExpect(jsonPath("$.position").value("ZAG"))
                .andExpect(jsonPath("$.positionLabel").value("Zagueiro"))
                .andExpect(jsonPath("$.overallSeverity").value("HIGH"))
                .andExpect(jsonPath("$.quantitativeCoverage.idealCount").value(4))
                .andExpect(jsonPath("$.quantitativeCoverage.totalPrimaryPlayers").value(4))
                .andExpect(jsonPath("$.quantitativeCoverage.professionalCount").value(3))
                .andExpect(jsonPath("$.quantitativeCoverage.youthCount").value(1))
                .andExpect(jsonPath("$.quantitativeCoverage.hasGap").value(false))
                .andExpect(jsonPath("$.depthHierarchy.requiredStarters").value(2))
                .andExpect(jsonPath("$.depthHierarchy.starterCount").value(1))
                .andExpect(jsonPath("$.depthHierarchy.hasGap").value(true))
                .andExpect(jsonPath("$.sportQuality.minimumMinutesThreshold").value(450))
                .andExpect(jsonPath("$.sportQuality.hasGap").value(true))
                .andExpect(jsonPath("$.dataReliability.currentSeasonYear").value(2026))
                .andExpect(jsonPath("$.dataReliability.prevSeasonYear").value(2025))
                .andExpect(jsonPath("$.dataReliability.newsRumorRosterSourceCount").value(4))
                .andExpect(jsonPath("$.suggestedNeed.position").value("ZAG"))
                .andExpect(jsonPath("$.suggestedNeed.maxAge").value(30))
                .andExpect(jsonPath("$.suggestedNeed.minMinutesPct").value(50.0))
                .andExpect(jsonPath("$.players", hasSize(4)))
                .andReturn();

        JsonNode root = objectMapper.readTree(res.getResponse().getContentAsString());

        Map<String, JsonNode> byName = new HashMap<>();
        for (JsonNode p : root.get("players")) {
            byName.put(p.get("name").asText(), p);
            assertThat(p.get("contractUntil").isNull()).isTrue();
            assertThat(p.get("contractDisplayLabel").asText()).isEqualTo("Contrato não informado");
            assertThat(p.get("dataConfidence").asText()).isEqualTo("NEWS_RUMOR");
        }

        assertThat(byName.keySet()).containsExactlyInAnyOrder(
                "Ricardo Silva",
                "Ricardo Graça",
                "William Alves",
                "Luciano Bico"
        );

        // Ricardo Silva: validated starter (>= 900 min, >= 50%, strong KPIs)
        JsonNode silva = byName.get("Ricardo Silva");
        assertThat(silva.get("hierarchyRole").asText()).isEqualTo("STARTER");
        assertThat(silva.get("hasValidTechnicalSample").asBoolean()).isTrue();
        assertThat(silva.get("avgRating").asDouble()).isEqualTo(6.92);

        // Ricardo Graça: 747 min in 2026, all modern technical KPIs are NULL in DB -> must stay null (never 0)
        JsonNode graca = byName.get("Ricardo Graça");
        assertThat(graca.get("hierarchyRole").asText()).isEqualTo("ROTATION");
        assertThat(graca.get("totalMinutes").asInt()).isEqualTo(747);
        assertThat(graca.get("avgRating").isNull()).isTrue();
        assertThat(graca.get("duelsWonPct").isNull()).isTrue();
        assertThat(graca.get("defActionsPer90").isNull()).isTrue();
        assertThat(graca.get("passAccuracy").isNull()).isTrue();

        // Luciano Bico: Youth U-20 with no official stats -> all stats stay null (never 0)
        JsonNode bico = byName.get("Luciano Bico");
        assertThat(bico.get("youthPromoted").asBoolean()).isTrue();
        assertThat(bico.get("hierarchyRole").asText()).isEqualTo("RESERVE_OR_YOUTH");
        assertThat(bico.get("totalMinutes").isNull()).isTrue();
        assertThat(bico.get("minutesPct").isNull()).isTrue();
        assertThat(bico.get("avgRating").isNull()).isTrue();
    }

    @Test
    void shouldReturn400BadRequestForAnyPositionOtherThanZag() throws Exception {
        long santaClubId = getFocusClubId();

        for (String unsupported : new String[]{"GOL", "LAT", "VOL", "MEI", "PON", "ATA"}) {
            String body = mockMvc.perform(get("/api/v1/clubs/{clubId}/positions/{pos}/diagnosis", santaClubId, unsupported))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.title").value("Posição não suportada"))
                    .andExpect(jsonPath("$.detail", containsString("exclusivamente para ZAG")))
                    .andReturn()
                    .getResponse()
                    .getContentAsString();

            assertThat(body).doesNotContain("com.scoutcoral");
            assertThat(body).doesNotContain("java.lang");
        }

        // Invalid enum string also returns 400 ProblemDetail without leaking internals
        String invalidBody = mockMvc.perform(get("/api/v1/clubs/{clubId}/positions/INVALID/diagnosis", santaClubId))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Parâmetro inválido"))
                .andReturn()
                .getResponse()
                .getContentAsString();
        assertThat(invalidBody).doesNotContain("com.scoutcoral");
    }

    @Test
    void shouldReturn404NotFoundWhenClubDoesNotExist() throws Exception {
        mockMvc.perform(get("/api/v1/clubs/999999/positions/ZAG/diagnosis"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Recurso não encontrado"));
    }
}
