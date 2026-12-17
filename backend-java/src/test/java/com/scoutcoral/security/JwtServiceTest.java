package com.scoutcoral.security;

import com.scoutcoral.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.lang.reflect.Field;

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
}
