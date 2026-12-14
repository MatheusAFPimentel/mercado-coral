package com.scoutcoral.dto;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ShortlistStatus;
import java.time.LocalDate;

public record RecommendedPlayerDto(
        Long playerId,
        String name,
        Integer age,
        Position primaryPosition,
        Position secondaryPosition,
        Foot preferredFoot,
        Integer heightCm,
        String currentClubName,
        String currentClubShortName,
        String competitionName,
        Integer competitionTier,
        AvailabilityStatus availabilityStatus,
        LocalDate contractUntil,
        Integer salaryTierEstimate,
        Integer matchesPlayed,
        Integer totalMinutes,
        double minutesPct,
        Integer goals,
        Integer assists,
        double goalsPer90,
        double assistsPer90,
        double cardsPer90,
        double consistencyScore,
        double fitScore,
        ScoreBreakdownDto breakdown,
        ShortlistStatus shortlistStatus
) {}
