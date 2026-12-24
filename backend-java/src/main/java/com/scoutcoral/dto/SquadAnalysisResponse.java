package com.scoutcoral.dto;

import java.util.List;

public record SquadAnalysisResponse(
        ClubSummaryDto club,
        int squadSize,
        Double averageAge,
        Double averageRating,
        int averageRatingSampleCount,
        int officialStatsCount,
        int expiringContractsCount,
        List<PositionGapDto> positionGaps,
        List<SquadPlayerDto> players,
        List<ClubNeedDto> configuredNeeds,
        int readyXiCount,
        int youthCount,
        int medicalAlertCount
) {}
