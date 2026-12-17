package com.scoutcoral.dto;

import java.util.List;

public record PlayerComparisonResponse(
        ClubSummaryDto targetClub,
        RecommendedPlayerDto candidate,
        List<SquadPlayerDto> incumbentPlayersInPosition,
        String existingAnalystNotes,
        List<MetricPercentileDto> metricPercentiles,
        TacticalArchetypeDto tacticalArchetype,
        String existingVideoUrl
) {}
