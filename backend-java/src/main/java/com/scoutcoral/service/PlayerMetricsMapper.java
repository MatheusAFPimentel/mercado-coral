package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Club;
import com.scoutcoral.domain.Player;
import com.scoutcoral.domain.PlayerSeasonSummary;
import com.scoutcoral.domain.PlayerStint;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.SquadPlayerDto;

import java.time.LocalDate;
import java.time.Period;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Shared pure mapping helpers for converting entities and season summaries into DTOs.
 */
public final class PlayerMetricsMapper {

    private static final LocalDate SEASON_2027_START = LocalDate.of(2027, 1, 1);
    private static final LocalDate SEASON_2027_DEFAULT_REF = LocalDate.of(2027, 2, 1);

    private PlayerMetricsMapper() {}

    public static ClubSummaryDto toClubSummary(Club club) {
        return new ClubSummaryDto(
                club.getId(),
                club.getExternalId(),
                club.getName(),
                club.getShortName(),
                club.getState(),
                club.getBudgetTier()
        );
    }

    public static int computeAge(LocalDate birthDate, LocalDate referenceDate) {
        if (birthDate == null) {
            return 25;
        }
        return Math.max(15, Period.between(birthDate, referenceDate).getYears());
    }

    public static LocalDate contractReferenceDate() {
        LocalDate now = LocalDate.now();
        return now.isAfter(SEASON_2027_START) ? now : SEASON_2027_DEFAULT_REF;
    }

    public static Integer computeContractMonthsRemaining(LocalDate contractUntil) {
        if (contractUntil == null) {
            return null;
        }
        long months = ChronoUnit.MONTHS.between(contractReferenceDate(), contractUntil);
        return (int) Math.max(0L, months);
    }

    public static boolean isPreContractEligible(AvailabilityStatus status, Integer contractMonthsRemaining) {
        return status == AvailabilityStatus.FREE_AGENT
                || status == AvailabilityStatus.EXPIRING
                || (contractMonthsRemaining != null && contractMonthsRemaining <= 6);
    }

    public static String summaryKey(Long playerId, Long clubId, Long seasonId) {
        return playerId + ":" + clubId + ":" + seasonId;
    }

    public static Map<String, PlayerSeasonSummary> indexSummaries(List<PlayerSeasonSummary> summaries) {
        return summaries.stream().collect(Collectors.toMap(
                s -> summaryKey(s.getPlayer().getId(), s.getClub().getId(), s.getSeason().getId()),
                s -> s,
                (a, b) -> a
        ));
    }

    public static SquadPlayerDto toSquadPlayerDto(
            PlayerStint stint,
            PlayerSeasonSummary summary,
            LocalDate referenceDate
    ) {
        Player p = stint.getPlayer();
        int age = computeAge(p.getBirthDate(), referenceDate);
        Integer contractMonthsRemaining = computeContractMonthsRemaining(stint.getContractUntil());
        boolean preContractEligible = isPreContractEligible(stint.getAvailabilityStatus(), contractMonthsRemaining);

        return new SquadPlayerDto(
                p.getId(),
                p.getName(),
                age,
                p.getPrimaryPosition(),
                p.getSecondaryPosition(),
                p.getPreferredFoot(),
                p.getHeightCm(),
                stint.getShirtNumber(),
                stint.getContractUntil(),
                contractMonthsRemaining,
                preContractEligible,
                stint.getAvailabilityStatus(),
                stint.getSalaryTierEstimate(),
                stint.getSeason().getCompetition().getName(),
                summary != null ? summary.getMatchesPlayed() : 0,
                summary != null ? summary.getMatchesStarted() : 0,
                summary != null ? summary.getTotalMinutes() : 0,
                summary != null ? summary.getMinutesPct().doubleValue() : 0.0,
                summary != null ? summary.getGoals() : 0,
                summary != null ? summary.getAssists() : 0,
                summary != null ? summary.getGoalsPer90().doubleValue() : 0.0,
                summary != null ? summary.getAssistsPer90().doubleValue() : 0.0,
                summary != null ? summary.getCardsPer90().doubleValue() : 0.0,
                summary != null ? summary.getConsistencyScore().doubleValue() : 0.0
        );
    }
}
