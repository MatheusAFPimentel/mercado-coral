package com.scoutcoral.service;

import com.scoutcoral.domain.User;
import com.scoutcoral.dto.AuthGoogleRequest;
import com.scoutcoral.dto.AuthLoginRequest;
import com.scoutcoral.dto.AuthRegisterRequest;
import com.scoutcoral.dto.AuthResponse;
import com.scoutcoral.exception.BusinessRuleException;
import com.scoutcoral.exception.UnauthorizedException;
import com.scoutcoral.repository.UserRepository;
import com.scoutcoral.security.GoogleIdTokenVerifier;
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

    @Mock
    private GoogleIdTokenVerifier googleVerifier;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(userRepository, passwordEncoder, jwtService, googleVerifier);
    }

    @Test
    void googleLoginShouldCreateNewUserWithUserRoleAndNoPassword() {
        when(googleVerifier.isEnabled()).thenReturn(true);
        when(googleVerifier.verify("tok")).thenReturn(Optional.of(
                new GoogleIdTokenVerifier.GoogleIdentity("g-123", "Torcedor@Gmail.com", "Torcedor Coral")));
        when(userRepository.findByGoogleSub("g-123")).thenReturn(Optional.empty());
        when(userRepository.findByEmailIgnoreCase("torcedor@gmail.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jwtService.generateToken(any(User.class))).thenReturn("jwt");

        AuthResponse response = authService.loginWithGoogle(new AuthGoogleRequest("tok"));

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        User saved = captor.getValue();
        assertThat(saved.getRole()).isEqualTo("USER");
        assertThat(saved.getPasswordHash()).isNull();
        assertThat(saved.getGoogleSub()).isEqualTo("g-123");
        assertThat(saved.getEmail()).isEqualTo("torcedor@gmail.com");
        assertThat(response.token()).isEqualTo("jwt");
    }

    @Test
    void googleLoginShouldRejectInvalidToken() {
        when(googleVerifier.isEnabled()).thenReturn(true);
        when(googleVerifier.verify("bad")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.loginWithGoogle(new AuthGoogleRequest("bad")))
                .isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void googleLoginShouldFailClearlyWhenNotConfigured() {
        when(googleVerifier.isEnabled()).thenReturn(false);

        assertThatThrownBy(() -> authService.loginWithGoogle(new AuthGoogleRequest("tok")))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void passwordLoginShouldFailForGoogleOnlyAccount() {
        User googleUser = new User();
        googleUser.setEmail("g@gmail.com");
        when(userRepository.findByEmailIgnoreCase("g@gmail.com")).thenReturn(Optional.of(googleUser));

        assertThatThrownBy(() -> authService.login(new AuthLoginRequest("g@gmail.com", "Qualquer123")))
                .isInstanceOf(UnauthorizedException.class);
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
