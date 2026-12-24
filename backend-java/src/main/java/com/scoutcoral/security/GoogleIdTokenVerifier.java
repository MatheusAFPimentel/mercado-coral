package com.scoutcoral.security;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Instant;
import java.util.Optional;
import java.util.Set;

/**
 * Verifies Google Identity Services ID tokens against Google's official tokeninfo endpoint.
 * Outbound URL is fixed (no user-controlled destination -> no SSRF). The token itself is
 * sent as a query parameter only to Google over HTTPS.
 */
@Component
public class GoogleIdTokenVerifier {

    private static final Logger log = LoggerFactory.getLogger(GoogleIdTokenVerifier.class);
    private static final String TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";
    private static final Set<String> VALID_ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    private final String clientId;
    private final RestClient restClient;

    public GoogleIdTokenVerifier(@Value("${app.auth.google.client-id:}") String clientId) {
        this.clientId = clientId == null ? "" : clientId.trim();
        this.restClient = RestClient.create();
    }

    public boolean isEnabled() {
        return !clientId.isEmpty();
    }

    public record GoogleIdentity(String sub, String email, String name) {}

    public Optional<GoogleIdentity> verify(String idToken) {
        if (!isEnabled() || idToken == null || idToken.isBlank() || idToken.length() > 4096) {
            return Optional.empty();
        }
        try {
            JsonNode body = restClient.get()
                    .uri(TOKENINFO_URL + "?id_token={t}", idToken)
                    .retrieve()
                    .body(JsonNode.class);
            return validateClaims(body);
        } catch (RestClientException ex) {
            log.warn("event=google_token_rejected reason=tokeninfo_error");
            return Optional.empty();
        }
    }

    Optional<GoogleIdentity> validateClaims(JsonNode body) {
        if (body == null) return Optional.empty();
        String aud = body.path("aud").asText("");
        String iss = body.path("iss").asText("");
        String sub = body.path("sub").asText("");
        String email = body.path("email").asText("");
        boolean emailVerified = "true".equalsIgnoreCase(body.path("email_verified").asText(""));
        long exp = body.path("exp").asLong(0);

        if (!clientId.equals(aud) || !VALID_ISSUERS.contains(iss) || sub.isBlank()
                || email.isBlank() || !emailVerified || exp <= Instant.now().getEpochSecond()) {
            log.warn("event=google_token_rejected reason=invalid_claims");
            return Optional.empty();
        }
        String name = body.path("name").asText("").trim();
        if (name.isEmpty()) name = email.substring(0, email.indexOf('@'));
        if (name.length() > 100) name = name.substring(0, 100);
        return Optional.of(new GoogleIdentity(sub, email, name));
    }
}
