package com.scoutcoral.security;

import com.scoutcoral.domain.User;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    @Test
    void shouldRejectDefaultDevSecretWhenProdProfileIsActive() {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");

        assertThatThrownBy(() -> new JwtService(JwtService.DEFAULT_DEV_SECRET, 24, false, prodEnv))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("32 bytes");
    }

    @Test
    void shouldRejectShortSecretWhenProdProfileIsActive() {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");

        assertThatThrownBy(() -> new JwtService("too-short-secret", 24, false, prodEnv))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("32 bytes");
    }

    @Test
    void shouldGenerateAndParseTokenWithNormalizedRoleAndNoDuplicateRolePrefix() throws Exception {
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");
        String strongSecret = "prod-super-strong-jwt-secret-key-with-more-than-32-bytes";

        JwtService jwtService = new JwtService(strongSecret, 24, false, prodEnv);

        User admin = new User();
        Field idField = User.class.getDeclaredField("id");
        idField.setAccessible(true);
        idField.set(admin, 42L);
        admin.setName("Admin Coral");
        admin.setEmail("admin@scoutcoral.dev");
        admin.setRole("ROLE_ADMIN");

        String token = jwtService.generateToken(admin);
        AuthenticatedUser parsed = jwtService.parseToken(token).orElseThrow();

        assertThat(parsed.id()).isEqualTo(42L);
        assertThat(parsed.role()).isEqualTo("ADMIN");
        assertThat(JwtAuthenticationFilter.toAuthority(parsed.role())).isEqualTo("ROLE_ADMIN");
        assertThat(JwtAuthenticationFilter.toAuthority("ROLE_ADMIN")).isEqualTo("ROLE_ADMIN");
        assertThat(JwtAuthenticationFilter.toAuthority(null)).isEqualTo("ROLE_USER");
    }

    @Test
    void shouldEmbedAndRequireExpectedIssuer() {
        String strongSecret = "prod-super-strong-jwt-secret-key-with-more-than-32-bytes";
        JwtService jwtService = new JwtService(strongSecret, 24, true);

        Instant now = Instant.now();
        var key = Keys.hmacShaKeyFor(strongSecret.getBytes(StandardCharsets.UTF_8));

        String tokenWithWrongIssuer = Jwts.builder()
                .issuer("other-service")
                .subject("42")
                .claim("email", "admin@scoutcoral.dev")
                .claim("name", "Admin Coral")
                .claim("role", "ADMIN")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(key, Jwts.SIG.HS256)
                .compact();

        String tokenWithoutIssuer = Jwts.builder()
                .subject("42")
                .claim("email", "admin@scoutcoral.dev")
                .claim("name", "Admin Coral")
                .claim("role", "ADMIN")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(key, Jwts.SIG.HS256)
                .compact();

        assertThat(jwtService.parseToken(tokenWithWrongIssuer)).isEmpty();
        assertThat(jwtService.parseToken(tokenWithoutIssuer)).isEmpty();
    }
}
