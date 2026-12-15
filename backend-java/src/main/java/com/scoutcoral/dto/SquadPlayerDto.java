package com.scoutcoral.dto;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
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
        boolean hasOfficialStats,
        Integer matchesPlayed,
        Integer matchesStarted,
        Integer totalMinutes,
        Double minutesPct,
        Integer goals,
        Integer assists,
        Double goalsPer90,
        Double assistsPer90,
        Double cardsPer90,
        Double consistencyScore,
        DataConfidence dataConfidence,
        String dataSource,
        String sourceNote
) {}
