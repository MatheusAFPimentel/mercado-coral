package com.scoutcoral.dto;

import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;

public record PositionGapDto(
        Position position,
        String positionLabel,
        int totalPlayers,
        int reliablePlayers,
        int expiringContracts,
        double averageAge,
        double averageMinutesPct,
        Priority gapSeverity,
        String diagnosis
) {}
