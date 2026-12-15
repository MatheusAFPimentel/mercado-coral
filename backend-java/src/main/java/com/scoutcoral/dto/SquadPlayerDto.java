package com.scoutcoral.dto;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import java.time.LocalDate;

public record SquadPlayerDto(
        Long playerId,
        String name,
        Integer age,
        Position primaryPosition,
        Position secondaryPosition,
        Foot preferredFoot,
        Integer heightCm,
        Integer shirtNumber,
        LocalDate contractUntil,
        Integer contractMonthsRemaining,
        boolean preContractEligible,
        AvailabilityStatus availabilityStatus,
        Integer salaryTierEstimate,
        String competitionName,
        Integer matchesPlayed,
        Integer matchesStarted,
        Integer totalMinutes,
        double minutesPct,
        Integer goals,
        Integer assists,
        double goalsPer90,
        double assistsPer90,
        double cardsPer90,
        double consistencyScore
) {}
