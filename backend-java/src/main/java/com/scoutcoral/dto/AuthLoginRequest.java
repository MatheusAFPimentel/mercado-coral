package com.scoutcoral.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AuthLoginRequest(
        @NotBlank(message = "E-mail é obrigatório.")
        @Email(message = "E-mail inválido.")
        @Size(max = 160)
        String email,

        @NotBlank(message = "Senha é obrigatória.")
        @Size(max = 128)
        String password
) {}
