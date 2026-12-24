package com.scoutcoral.service;

import com.scoutcoral.domain.User;
import com.scoutcoral.dto.AuthGoogleRequest;
import com.scoutcoral.dto.AuthLoginRequest;
import com.scoutcoral.dto.AuthRegisterRequest;
import com.scoutcoral.dto.AuthResponse;
import com.scoutcoral.dto.UserProfileDto;
import com.scoutcoral.exception.BusinessRuleException;
import com.scoutcoral.exception.ConflictException;
import com.scoutcoral.exception.UnauthorizedException;
import com.scoutcoral.repository.UserRepository;
import com.scoutcoral.security.GoogleIdTokenVerifier;
import com.scoutcoral.security.GoogleIdTokenVerifier.GoogleIdentity;
import com.scoutcoral.security.JwtService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Locale;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final String INVALID_CREDENTIALS_MSG = "E-mail ou senha inválidos.";
    private static final String DEFAULT_ROLE = "USER";
    static final String DUMMY_BCRYPT_HASH = "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final GoogleIdTokenVerifier googleVerifier;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            GoogleIdTokenVerifier googleVerifier
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.googleVerifier = googleVerifier;
    }

    @Transactional
    public AuthResponse loginWithGoogle(AuthGoogleRequest request) {
        if (!googleVerifier.isEnabled()) {
            throw new BusinessRuleException("Login com Google ainda não está configurado neste ambiente.");
        }
        GoogleIdentity identity = googleVerifier.verify(request.credential())
                .orElseThrow(() -> new UnauthorizedException("Não foi possível validar sua conta Google."));

        String email = normalizeEmail(identity.email());
        User user = userRepository.findByGoogleSub(identity.sub())
                .or(() -> userRepository.findByEmailIgnoreCase(email))
                .orElse(null);

        if (user == null) {
            user = new User();
            user.setName(identity.name());
            user.setEmail(email);
            user.setRole(DEFAULT_ROLE);
            user.setAuthProvider("GOOGLE");
            user.setCreatedAt(LocalDateTime.now());
        }
        if (user.getGoogleSub() == null) {
            // E-mail verified by Google: safe to link to an existing local account
            user.setGoogleSub(identity.sub());
        } else if (!user.getGoogleSub().equals(identity.sub())) {
            throw new UnauthorizedException("Não foi possível validar sua conta Google.");
        }
        User saved = userRepository.save(user);
        log.info("event=google_login userId={}", saved.getId());

        return new AuthResponse(jwtService.generateToken(saved), jwtService.getExpirationSeconds(), toProfile(saved));
    }

    @Transactional
    public AuthResponse register(AuthRegisterRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("Já existe uma conta cadastrada com este e-mail.");
        }

        User user = new User();
        user.setName(request.name().trim());
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(DEFAULT_ROLE);
        user.setCreatedAt(LocalDateTime.now());

        User saved = userRepository.save(user);
        log.info("user_registered userId={} role={}", saved.getId(), saved.getRole());

        String token = jwtService.generateToken(saved);
        return new AuthResponse(
                token,
                jwtService.getExpirationSeconds(),
                toProfile(saved)
        );
    }

    @Transactional(readOnly = true)
    public AuthResponse login(AuthLoginRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);

        if (user == null) {
            // Equalize BCrypt execution time to prevent user-enumeration timing attacks (VULN-03)
            passwordEncoder.matches(request.password(), DUMMY_BCRYPT_HASH);
            log.warn("event=login_failed");
            throw new UnauthorizedException(INVALID_CREDENTIALS_MSG);
        }

        if (user.getPasswordHash() == null || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            if (user.getPasswordHash() == null) {
                passwordEncoder.matches(request.password(), DUMMY_BCRYPT_HASH);
            }
            log.warn("event=login_failed");
            throw new UnauthorizedException(INVALID_CREDENTIALS_MSG);
        }

        String token = jwtService.generateToken(user);
        return new AuthResponse(
                token,
                jwtService.getExpirationSeconds(),
                toProfile(user)
        );
    }

    @Transactional(readOnly = true)
    public UserProfileDto getProfile(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new UnauthorizedException("Sessão inválida ou usuário não encontrado."));
        return toProfile(user);
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static String normalizeRole(String role) {
        if (role == null || role.isBlank()) {
            return DEFAULT_ROLE;
        }
        String upper = role.trim().toUpperCase(Locale.ROOT);
        return upper.startsWith("ROLE_") ? upper.substring("ROLE_".length()) : upper;
    }

    private static UserProfileDto toProfile(User user) {
        return new UserProfileDto(user.getId(), user.getName(), user.getEmail(), normalizeRole(user.getRole()));
    }
}
