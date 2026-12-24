package com.scoutcoral.dto;

import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ScoutingProfile;
import java.util.List;
import java.util.Map;

public record ScoutingRecommendationResponse(
        ClubSummaryDto targetClub,
        Position position,
        ScoutingProfile profile,
        int maxSalaryTier,
        int maxAge,
        double minMinutesPct,
        int totalCandidatesEvaluated,
        List<RecommendedPlayerDto> recommendations,
        Map<String, Integer> intentCounts,
        int totalMatched,
        int page,
        boolean hasMore,
        String lastDataSyncDate,
        List<String> availableClubs
) {}
