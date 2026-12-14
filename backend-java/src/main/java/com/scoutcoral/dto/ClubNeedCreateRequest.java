package com.scoutcoral.dto;

import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public record ClubNeedCreateRequest(
        @NotNull(message = "Posição é obrigatória")
        Position position,

        @NotNull(message = "Prioridade é obrigatória")
        Priority priority,

        @NotNull
        @DecimalMin(value = "0.0", message = "Minutagem mínima deve ser >= 0")
        @DecimalMax(value = "100.0", message = "Minutagem mínima deve ser <= 100")
        BigDecimal minMinutesPct,

        @NotNull
        @Min(value = 16, message = "Idade máxima deve ser >= 16")
        @Max(value = 45, message = "Idade máxima deve ser <= 45")
        Integer maxAge,

        @NotNull
        @Min(value = 1, message = "Faixa salarial deve estar entre 1 e 5")
        @Max(value = 5, message = "Faixa salarial deve estar entre 1 e 5")
        Integer maxSalaryTier,

        @Size(max = 500)
        String notes
) {}
