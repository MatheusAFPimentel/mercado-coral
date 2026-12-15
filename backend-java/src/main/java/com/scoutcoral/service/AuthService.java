package com.scoutcoral.service;

import com.scoutcoral.domain.User;
import com.scoutcoral.dto.AuthLoginRequest;
import com.scoutcoral.dto.AuthRegisterRequest;
import com.scoutcoral.dto.AuthResponse;
import com.scoutcoral.dto.UserProfileDto;
import com.scoutcoral.exception.ConflictException;
import com.scoutcoral.exception.UnauthorizedException;
import com.scoutcoral.repository.UserRepository;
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

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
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
        user.setCreatedAt(LocalDateTime.now());

        User saved = userRepository.save(user);
        log.info("user_registered userId={}", saved.getId());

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
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new UnauthorizedException(INVALID_CREDENTIALS_MSG));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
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

    private static UserProfileDto toProfile(User user) {
        return new UserProfileDto(user.getId(), user.getName(), user.getEmail());
    }
}
