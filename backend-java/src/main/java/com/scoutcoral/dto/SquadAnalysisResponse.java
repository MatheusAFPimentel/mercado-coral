package com.scoutcoral.dto;

import java.util.List;

public record SquadAnalysisResponse(
        ClubSummaryDto club,
        int squadSize,
        double averageAge,
        int expiringContractsCount,
        List<PositionGapDto> positionGaps,
        List<SquadPlayerDto> players,
        List<ClubNeedDto> configuredNeeds
) {}
