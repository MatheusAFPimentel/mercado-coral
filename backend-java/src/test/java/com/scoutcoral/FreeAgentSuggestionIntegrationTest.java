package com.scoutcoral;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.scoutcoral.domain.User;
import com.scoutcoral.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class FreeAgentSuggestionIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    private String registerAndGetToken(String name, String email) throws Exception {
        String body = """
                {
                  "name": "%s",
                  "email": "%s",
                  "password": "Password123"
                }
                """.formatted(name, email);

        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return json.get("token").asText();
    }

    private String loginAsAdmin(String name, String email) throws Exception {
        registerAndGetToken(name, email);
        User user = userRepository.findByEmailIgnoreCase(email).orElseThrow();
        user.setRole("ADMIN");
        userRepository.save(user);

        String loginBody = """
                {
                  "email": "%s",
                  "password": "Password123"
                }
                """.formatted(email);

        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginBody))
                .andExpect(status().isOk())
                .andReturn();

        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    @Test
    void shouldEnforceRbacRateLimitAndPublishApprovedCommunityFreeAgent() throws Exception {
        String userToken = registerAndGetToken("Torcedor Coral", "torcedor-fa@scoutcoral.dev");
        String adminToken = loginAsAdmin("Admin Coral", "admin-fa@scoutcoral.dev");

        // 1. Non-HTTPS URL rejected
        mockMvc.perform(post("/api/v1/scouting/free-agent-suggestions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "playerName": "Atleta Invalido",
                                  "position": "VOL",
                                  "lastClubName": "Guarani",
                                  "sourceUrl": "http://example.com/noticia"
                                }
                                """))
                .andExpect(status().isUnprocessableEntity());

        // 2. Submit 3 valid suggestions (limit = 3 per 24h)
        MvcResult firstRes = mockMvc.perform(post("/api/v1/scouting/free-agent-suggestions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "playerName": "Lucas Rescisao Teste",
                                  "position": "VOL",
                                  "lastClubName": "Guarani Campinas",
                                  "sourceUrl": "https://ge.globo.com/futebol/noticia/rescisao-teste.ghtml",
                                  "notes": "Rescindiu contrato ontem"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();
        long firstId = objectMapper.readTree(firstRes.getResponse().getContentAsString()).get("id").asLong();

        for (int i = 2; i <= 3; i++) {
            mockMvc.perform(post("/api/v1/scouting/free-agent-suggestions")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "playerName": "Atleta Livre %d",
                                      "position": "ZAG",
                                      "lastClubName": "CRB",
                                      "sourceUrl": "https://ge.globo.com/futebol/noticia/livre-%d.ghtml"
                                    }
                                    """.formatted(i, i)))
                    .andExpect(status().isCreated());
        }

        // 3. 4th suggestion within 24h blocked
        mockMvc.perform(post("/api/v1/scouting/free-agent-suggestions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "playerName": "Atleta Livre 4",
                                  "position": "ATA",
                                  "lastClubName": "CRB",
                                  "sourceUrl": "https://ge.globo.com/futebol/noticia/livre-4.ghtml"
                                }
                                """))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail", containsString("Limite diário")));

        // 4. USER cannot access ADMIN moderation endpoint
        mockMvc.perform(get("/api/v1/admin/free-agent-suggestions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken))
                .andExpect(status().isForbidden());

        // 5. ADMIN approves first suggestion
        mockMvc.perform(post("/api/v1/admin/free-agent-suggestions/" + firstId + "/approve")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"reviewNote": "Fonte conferida no ge."}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        // 6. Approved free agent now appears in Radar with FREE_AGENT filter
        mockMvc.perform(get("/api/v1/scouting/recommendations")
                        .param("clubId", "1")
                        .param("availability", "FREE_AGENT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendations[*].name", hasItem("Lucas Rescisao Teste")));
    }
}
