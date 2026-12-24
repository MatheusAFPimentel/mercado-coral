package com.scoutcoral.dto;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.MarketRealism;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ShortlistStatus;
import com.scoutcoral.domain.SquadRoleTag;
import java.time.LocalDate;
import java.util.List;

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
        Integer contractMonthsRemaining,
        boolean preContractEligible,
        Integer salaryTierEstimate,
        boolean hasOfficialStats,
        Integer matchesPlayed,
        Integer totalMinutes,
        Double minutesPct,
        Integer goals,
        Integer assists,
        Double goalsPer90,
        Double assistsPer90,
        Double cardsPer90,
        Double consistencyScore,
        Double avgRating,
        Double shotsOnTargetPer90,
        Double keyPassesPer90,
        Double passAccuracy,
        Double tacklesPer90,
        Double interceptionsPer90,
        Double duelsWonPct,
        Double dribblesPer90,
        Double savesPer90,
        DataConfidence dataConfidence,
        String dataSource,
        String sourceNote,
        double fitScore,
        ScoreBreakdownDto breakdown,
        SquadRoleTag squadRoleTag,
        String benchmarkPlayerName,
        Double deltaMinutesPct,
        Double deltaProductionScore,
        Double deltaAge,
        ShortlistStatus shortlistStatus,
        Integer seasonYear,
        String opportunityTag,
        MarketRealism marketRealism,
        String realismReason,
        boolean recentlyTransferred,
        LocalDate lastTransferDate,
        String lastTransferClub,
        String lastTransferNote,
        int injuryCountRecent,
        LocalDate lastInjuryDate,
        String lastInjuryReason,
        String photoUrl,
        List<CareerSeasonDto> careerHistory
) {
    public RecommendedPlayerDto withCareerHistory(List<CareerSeasonDto> history) {
        return new RecommendedPlayerDto(
                playerId, name, age, primaryPosition, secondaryPosition, preferredFoot, heightCm,
                currentClubName, currentClubShortName, competitionName, competitionTier,
                availabilityStatus, contractUntil, contractMonthsRemaining, preContractEligible,
                salaryTierEstimate, hasOfficialStats, matchesPlayed, totalMinutes, minutesPct,
                goals, assists, goalsPer90, assistsPer90, cardsPer90, consistencyScore, avgRating,
                shotsOnTargetPer90, keyPassesPer90, passAccuracy, tacklesPer90, interceptionsPer90,
                duelsWonPct, dribblesPer90, savesPer90, dataConfidence, dataSource, sourceNote,
                fitScore, breakdown, squadRoleTag, benchmarkPlayerName, deltaMinutesPct,
                deltaProductionScore, deltaAge, shortlistStatus, seasonYear, opportunityTag,
                marketRealism, realismReason, recentlyTransferred, lastTransferDate, lastTransferClub,
                lastTransferNote, injuryCountRecent, lastInjuryDate, lastInjuryReason, photoUrl,
                history != null ? history : List.of()
        );
    }
}
