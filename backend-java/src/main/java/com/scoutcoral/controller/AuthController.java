package com.scoutcoral.controller;

import com.scoutcoral.dto.AuthGoogleRequest;
import com.scoutcoral.dto.AuthLoginRequest;
import com.scoutcoral.dto.AuthRegisterRequest;
import com.scoutcoral.dto.AuthResponse;
import com.scoutcoral.dto.UserProfileDto;
import com.scoutcoral.security.AuthenticatedUser;
import com.scoutcoral.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@Validated
@RequestMapping("/api/v1/auth")
@Tag(name = "Autenticação", description = "Cadastro e login público (Building in Public) para shortlist pessoal")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Cria uma conta pública gratuita e retorna JWT")
    public AuthResponse register(@Valid @RequestBody AuthRegisterRequest request) {
        return authService.register(request);
    }

    @PostMapping("/login")
    @Operation(summary = "Autentica com e-mail e senha e retorna JWT")
    public AuthResponse login(@Valid @RequestBody AuthLoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/google")
    @Operation(summary = "Cria conta ou entra com Google (ID token do Google Identity Services)")
    public AuthResponse google(@Valid @RequestBody AuthGoogleRequest request) {
        return authService.loginWithGoogle(request);
    }

    @GetMapping("/me")
    @Operation(summary = "Retorna o perfil do usuário autenticado")
    public UserProfileDto me(@AuthenticationPrincipal AuthenticatedUser user) {
        return authService.getProfile(user.id());
    }
}
