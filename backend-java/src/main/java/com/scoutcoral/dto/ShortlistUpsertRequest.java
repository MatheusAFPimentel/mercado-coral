package com.scoutcoral.dto;

import com.scoutcoral.domain.ShortlistStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record ShortlistUpsertRequest(
        @NotNull(message = "clubNeedId é obrigatório")
        @Positive(message = "clubNeedId deve ser positivo")
        Long clubNeedId,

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
        String negotiationStage
) {}
