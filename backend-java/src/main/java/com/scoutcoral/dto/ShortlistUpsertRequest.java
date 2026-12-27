package com.scoutcoral.dto;

import com.scoutcoral.domain.ShortlistStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record ShortlistUpsertRequest(
        @Positive(message = "clubNeedId deve ser positivo")
        Long clubNeedId,

        @Positive(message = "clubId deve ser positivo")
        Long clubId,

        @NotNull(message = "playerId é obrigatório")
        @Positive(message = "playerId deve ser positivo")
        Long playerId,

        @NotNull(message = "status é obrigatório")
        ShortlistStatus status,

        @Size(max = 500)
        String analystNotes,

        @Size(max = 120)
        String consultedSalaryRange,

        @Size(max = 40)
        String negotiationStage,

        @Size(max = 500)
        @Pattern(
                regexp = "^(\\s*|\\s*https://[^\\s<>\"'\\p{Cntrl}]{4,490}\\s*)$",
                message = "Link de vídeo inválido. Informe uma URL segura iniciada por https://."
        )
        String videoUrl
) {}
