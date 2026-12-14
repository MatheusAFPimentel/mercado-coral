package com.scoutcoral.dto;

import com.scoutcoral.domain.ShortlistStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ShortlistUpsertRequest(
        @NotNull(message = "clubNeedId é obrigatório")
        Long clubNeedId,

        @NotNull(message = "playerId é obrigatório")
        Long playerId,

        @NotNull(message = "status é obrigatório")
        ShortlistStatus status,

        @Size(max = 500)
        String analystNotes
) {}
