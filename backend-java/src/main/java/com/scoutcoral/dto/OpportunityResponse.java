package com.scoutcoral.dto;

import com.scoutcoral.domain.OpportunityTier;

import java.util.List;

public record OpportunityResponse(
        ClubSummaryDto targetClub,
        OpportunityTier tier,
        String tierLabel,
        String seasonLabel,
        int totalEvaluated,
        List<OpportunityPlayerDto> opportunities
) {}
