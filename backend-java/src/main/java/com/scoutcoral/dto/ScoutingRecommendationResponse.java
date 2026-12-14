package com.scoutcoral.dto;

import com.scoutcoral.domain.Position;
import java.util.List;

public record ScoutingRecommendationResponse(
        ClubSummaryDto targetClub,
        Position position,
        int maxSalaryTier,
        int maxAge,
        double minMinutesPct,
        int totalCandidatesEvaluated,
        List<RecommendedPlayerDto> recommendations
) {}
