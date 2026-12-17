package com.scoutcoral.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "app.security.rate-limit.enabled=true",
        "app.security.rate-limit.auth-max-requests=10",
        "app.security.rate-limit.window-seconds=60"
})
class AuthRateLimitIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuthRateLimitFilter authRateLimitFilter;

    @BeforeEach
    void resetRateLimitState() {
        authRateLimitFilter.resetCounters();
    }

    @Test
    void shouldReturn429ProblemDetailWithRetryAfterOn11thConsecutiveLoginAttemptFromSameIp() throws Exception {
        String loginBody = """
                {
                  "email": "bruteforce@scoutcoral.dev",
                  "password": "WrongPassword123"
                }
                """;

        for (int i = 1; i <= 10; i++) {
            mockMvc.perform(post("/api/v1/auth/login")
                            .with(req -> {
                                req.setRemoteAddr("198.51.100.42");
                                return req;
                            })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(loginBody))
                    .andExpect(status().isUnauthorized());
        }

        // 11th request from same IP must be blocked with 429 RFC 7807 + Retry-After header
        mockMvc.perform(post("/api/v1/auth/login")
                        .with(req -> {
                            req.setRemoteAddr("198.51.100.42");
                            return req;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginBody))
                .andExpect(status().isTooManyRequests())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, matchesPattern("\\d+")))
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.title").value("Muitas requisições"))
                .andExpect(jsonPath("$.detail").isNotEmpty());

        // Different IP is still allowed to hit /login (returns 401, not 429)
        mockMvc.perform(post("/api/v1/auth/login")
                        .with(req -> {
                            req.setRemoteAddr("203.0.113.77");
                            return req;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginBody))
                .andExpect(status().isUnauthorized());

        // Public read endpoint is unaffected even from rate-limited IP
        mockMvc.perform(get("/api/v1/clubs/focus")
                        .with(req -> {
                            req.setRemoteAddr("198.51.100.42");
                            return req;
                        }))
                .andExpect(status().isOk());
    }

    @Test
    void shouldNotBypassRateLimitWhenSpoofingXForwardedForHeaderFromSameRemoteAddr() throws Exception {
        String loginBody = """
                {
                  "email": "spoof@scoutcoral.dev",
                  "password": "WrongPassword123"
                }
                """;

        for (int i = 1; i <= 10; i++) {
            mockMvc.perform(post("/api/v1/auth/login")
                            .header("X-Forwarded-For", "10.0.0." + i)
                            .with(req -> {
                                req.setRemoteAddr("198.51.100.99");
                                return req;
                            })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(loginBody))
                    .andExpect(status().isUnauthorized());
        }

        // 11th request from the same remoteAddr with a new spoofed X-Forwarded-For must still be blocked (429)
        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-Forwarded-For", "10.0.0.250")
                        .with(req -> {
                            req.setRemoteAddr("198.51.100.99");
                            return req;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginBody))
                .andExpect(status().isTooManyRequests())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, matchesPattern("\\d+")));
    }
}
