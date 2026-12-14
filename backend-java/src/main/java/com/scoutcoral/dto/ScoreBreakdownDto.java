package com.scoutcoral.dto;

public record ScoreBreakdownDto(
        double minutesScore,
        double productionScore,
        double ageScore,
        double availabilityScore,
        double budgetFitScore,
        String explanation
) {}
