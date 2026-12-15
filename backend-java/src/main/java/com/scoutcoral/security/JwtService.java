package com.scoutcoral.security;

import com.scoutcoral.domain.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

@Service
public class JwtService {

    private static final Logger log = LoggerFactory.getLogger(JwtService.class);
    private static final String DEFAULT_DEV_SECRET = "dev-only-insecure-secret-change-in-production-32bytes-min";
    private static final int MIN_SECRET_BYTES = 32;

    private final SecretKey signingKey;
    private final long expirationSeconds;

    public JwtService(
            @Value("${app.security.jwt.secret:}") String secret,
            @Value("${app.security.jwt.expiration-hours:24}") long expirationHours,
            @Value("${app.security.jwt.require-strong-secret:false}") boolean requireStrongSecret
    ) {
        String resolvedSecret = secret == null ? "" : secret.trim();
        byte[] secretBytes = resolvedSecret.getBytes(StandardCharsets.UTF_8);

        if (requireStrongSecret) {
            if (resolvedSecret.isEmpty() || secretBytes.length < MIN_SECRET_BYTES || DEFAULT_DEV_SECRET.equals(resolvedSecret)) {
                throw new IllegalStateException(
                        "JWT_SECRET environment variable must be configured with at least 32 bytes in production/postgres profile."
                );
            }
        } else {
            if (resolvedSecret.isEmpty() || secretBytes.length < MIN_SECRET_BYTES) {
                throw new IllegalStateException("app.security.jwt.secret must have at least 32 bytes.");
            }
            if (DEFAULT_DEV_SECRET.equals(resolvedSecret)) {
                log.warn("Using default development JWT secret. Set JWT_SECRET (>= 32 bytes) before deploying to production.");
            }
        }

        this.signingKey = Keys.hmacShaKeyFor(secretBytes);
        this.expirationSeconds = Math.max(1L, expirationHours) * 3600L;
    }

    public String generateToken(User user) {
        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(expirationSeconds);
        return Jwts.builder()
                .subject(String.valueOf(user.getId()))
                .claim("email", user.getEmail())
                .claim("name", user.getName())
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiresAt))
                .signWith(signingKey, Jwts.SIG.HS256)
                .compact();
    }

    public Optional<AuthenticatedUser> parseToken(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            Long userId = Long.parseLong(claims.getSubject());
            String email = claims.get("email", String.class);
            String name = claims.get("name", String.class);
            if (email == null || name == null) {
                return Optional.empty();
            }
            return Optional.of(new AuthenticatedUser(userId, name, email));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    public long getExpirationSeconds() {
        return expirationSeconds;
    }
}
