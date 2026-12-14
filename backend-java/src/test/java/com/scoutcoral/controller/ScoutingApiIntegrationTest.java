package com.scoutcoral.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ScoutingApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void shouldAnalyzeSantaCruzSquadAndReturnPositionalGaps() throws Exception {
        mockMvc.perform(get("/api/v1/clubs/1/squad-analysis"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.club.shortName").value("STA"))
                .andExpect(jsonPath("$.squadSize").value(15))
                .andExpect(jsonPath("$.positionGaps", hasSize(7)))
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
    void shouldCompareCandidateAgainstSantaCruzIncumbentsAndUpsertShortlist() throws Exception {
        // Candidate id 16 is Igor Cariús Jr. (LAT) in seeded MVP dataset
        mockMvc.perform(get("/api/v1/players/16/compare")
                        .param("clubId", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.candidate.primaryPosition").value("LAT"))
                .andExpect(jsonPath("$.incumbentPlayersInPosition", hasSize(greaterThanOrEqualTo(2))));

        mockMvc.perform(put("/api/v1/scouting/shortlists")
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
                .andExpect(jsonPath("$.fitScore", greaterThan(60.0)));
    }

    @Test
    void shouldReturnProblemDetailWhenClubDoesNotExist() throws Exception {
        mockMvc.perform(get("/api/v1/clubs/9999/squad-analysis"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Recurso não encontrado"));
    }
}
