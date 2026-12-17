package com.scoutcoral.service;

import com.scoutcoral.domain.User;
import com.scoutcoral.dto.AuthLoginRequest;
import com.scoutcoral.dto.AuthRegisterRequest;
import com.scoutcoral.dto.AuthResponse;
import com.scoutcoral.exception.UnauthorizedException;
import com.scoutcoral.repository.UserRepository;
import com.scoutcoral.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtService jwtService;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(userRepository, passwordEncoder, jwtService);
    }

    @Test
    void loginShouldRunDummyBcryptCheckWhenEmailDoesNotExistToEqualizeTiming() {
        when(userRepository.findByEmailIgnoreCase("ghost@scoutcoral.dev")).thenReturn(Optional.empty());
        when(passwordEncoder.matches("QualquerSenha123", AuthService.DUMMY_BCRYPT_HASH)).thenReturn(false);

        assertThatThrownBy(() -> authService.login(new AuthLoginRequest("ghost@scoutcoral.dev", "QualquerSenha123")))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessage("E-mail ou senha inválidos.");

        verify(passwordEncoder).matches(eq("QualquerSenha123"), eq(AuthService.DUMMY_BCRYPT_HASH));
    }

    @Test
    void registerShouldAlwaysAssignUserRole() {
        when(userRepository.existsByEmailIgnoreCase("novo@scoutcoral.dev")).thenReturn(false);
        when(passwordEncoder.encode("SenhaSegura123")).thenReturn("$2a$10$encodedHash");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(jwtService.generateToken(any(User.class))).thenReturn("jwt-token");
        when(jwtService.getExpirationSeconds()).thenReturn(86400L);

        AuthResponse response = authService.register(
                new AuthRegisterRequest("Novo Analista", "Novo@ScoutCoral.dev", "SenhaSegura123")
        );

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        assertThat(captor.getValue().getRole()).isEqualTo("USER");
        assertThat(response.user().role()).isEqualTo("USER");
    }
}
