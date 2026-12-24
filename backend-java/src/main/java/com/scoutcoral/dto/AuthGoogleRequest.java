package com.scoutcoral.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AuthGoogleRequest(
        @NotBlank(message = "Credencial do Google ausente.")
        @Size(max = 4096, message = "Credencial do Google inválida.")
        String credential
) {}
