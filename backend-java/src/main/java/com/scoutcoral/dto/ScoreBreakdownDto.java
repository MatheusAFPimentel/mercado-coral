package com.scoutcoral.dto;

import com.scoutcoral.domain.ScoutingProfile;
import java.util.List;

public record ScoreBreakdownDto(
        double minutesScore,
        double productionScore,
        double ageScore,
        double availabilityScore,
        double budgetFitScore,
        double squadFitAdjustment,
        double minutesMaxWeight,
        double productionMaxWeight,
        double ageMaxWeight,
        double availabilityMaxWeight,
        double budgetMaxWeight,
        ScoutingProfile profile,
        List<String> riskAlerts,
        String explanation
) {}
