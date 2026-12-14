package com.scoutcoral.dto;

import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;
import java.math.BigDecimal;

public record ClubNeedDto(
        Long id,
        Long clubId,
        Long seasonId,
        Position position,
        Priority priority,
        BigDecimal minMinutesPct,
        Integer maxAge,
        Integer maxSalaryTier,
        String notes
) {}
