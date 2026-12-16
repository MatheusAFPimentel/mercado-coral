package com.scoutcoral.dto;

import com.scoutcoral.domain.ScoutingProfile;

public record HeadToHeadComparisonResponse(
        ClubSummaryDto targetClub,
        ScoutingProfile profile,
        PlayerComparisonResponse playerA,
        PlayerComparisonResponse playerB,
        String executiveVerdict
) {}
