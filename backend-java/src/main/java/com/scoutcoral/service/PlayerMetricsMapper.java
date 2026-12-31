package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Club;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Player;
import com.scoutcoral.domain.PlayerSeasonSummary;
import com.scoutcoral.domain.PlayerStint;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.SquadPlayerDto;

import java.math.BigDecimal;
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

    public static final int DEFAULT_CURRENT_SEASON_YEAR = 2026;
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

    public static Integer computeAge(LocalDate birthDate, LocalDate referenceDate) {
        if (birthDate == null) {
            return null;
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

    public static DataConfidence resolveConfidence(PlayerStint stint, Player player) {
        if (stint.getDataConfidence() != null && stint.getDataConfidence() != DataConfidence.UNAVAILABLE) {
            return stint.getDataConfidence();
        }
        return player.getDataConfidence() != null ? player.getDataConfidence() : DataConfidence.UNAVAILABLE;
    }

    public static String resolveDataSource(PlayerStint stint, Player player) {
        return stint.getDataSource() != null ? stint.getDataSource() : player.getDataSource();
    }

    public static String resolveSourceNote(PlayerStint stint, Player player) {
        return stint.getSourceNote() != null ? stint.getSourceNote() : player.getSourceNote();
    }

    public static Double toDouble(BigDecimal value) {
        return value != null ? value.doubleValue() : null;
    }

    public static FitScoreCalculator.ModernKpis toModernKpis(PlayerSeasonSummary summary) {
        if (summary == null) {
            return FitScoreCalculator.ModernKpis.empty();
        }
        return new FitScoreCalculator.ModernKpis(
                toDouble(summary.getAvgRating()),
                toDouble(summary.getShotsOnTargetPer90()),
                toDouble(summary.getKeyPassesPer90()),
                toDouble(summary.getPassAccuracy()),
                toDouble(summary.getTacklesPer90()),
                toDouble(summary.getInterceptionsPer90()),
                toDouble(summary.getDuelsWonPct()),
                toDouble(summary.getDribblesPer90()),
                toDouble(summary.getSavesPer90())
        );
    }

    public static SquadPlayerDto toSquadPlayerDto(
            PlayerStint stint,
            PlayerSeasonSummary summary,
            LocalDate referenceDate
    ) {
        return toSquadPlayerDto(stint, summary, referenceDate, DEFAULT_CURRENT_SEASON_YEAR);
    }

    public static SquadPlayerDto toSquadPlayerDto(
            PlayerStint stint,
            PlayerSeasonSummary summary,
            LocalDate referenceDate,
            int currentSeasonYear
    ) {
        Player p = stint.getPlayer();
        Integer age = computeAge(p.getBirthDate(), referenceDate);
        Integer contractMonthsRemaining = computeContractMonthsRemaining(stint.getContractUntil());
        boolean preContractEligible = isPreContractEligible(stint.getAvailabilityStatus(), contractMonthsRemaining);
        boolean hasOfficialStats = summary != null;

        Integer rosterSeasonYear = stint.getSeason().getSeasonYear();
        Integer resolvedStatsYear = null;
        String resolvedStatsComp = null;
        if (hasOfficialStats) {
            resolvedStatsYear = summary.getStatsSeasonYear() != null
                    ? summary.getStatsSeasonYear()
                    : (rosterSeasonYear != null && rosterSeasonYear == currentSeasonYear + 1 ? currentSeasonYear : rosterSeasonYear);
            resolvedStatsComp = summary.getStatsCompetitionName() != null && !summary.getStatsCompetitionName().isBlank()
                    ? summary.getStatsCompetitionName()
                    : stint.getSeason().getCompetition().getName();
        }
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
                rosterSeasonYear,
                resolvedStatsYear,
                resolvedStatsComp,
                hasOfficialStats,
                hasOfficialStats ? summary.getMatchesPlayed() : null,
                hasOfficialStats ? summary.getMatchesStarted() : null,
                hasOfficialStats ? summary.getTotalMinutes() : null,
                hasOfficialStats ? summary.getMinutesPct().doubleValue() : null,
                hasOfficialStats ? summary.getGoals() : null,
                hasOfficialStats ? summary.getAssists() : null,
                hasOfficialStats ? summary.getGoalsPer90().doubleValue() : null,
                hasOfficialStats ? summary.getAssistsPer90().doubleValue() : null,
                hasOfficialStats ? summary.getCardsPer90().doubleValue() : null,
                hasOfficialStats ? summary.getConsistencyScore().doubleValue() : null,
                hasOfficialStats ? toDouble(summary.getAvgRating()) : null,
                hasOfficialStats ? toDouble(summary.getShotsOnTargetPer90()) : null,
                hasOfficialStats ? toDouble(summary.getKeyPassesPer90()) : null,
                hasOfficialStats ? toDouble(summary.getPassAccuracy()) : null,
                hasOfficialStats ? toDouble(summary.getTacklesPer90()) : null,
                hasOfficialStats ? toDouble(summary.getInterceptionsPer90()) : null,
                hasOfficialStats ? toDouble(summary.getDuelsWonPct()) : null,
                hasOfficialStats ? toDouble(summary.getDribblesPer90()) : null,
                hasOfficialStats ? toDouble(summary.getSavesPer90()) : null,
                hasOfficialStats ? toDouble(summary.getGoalsConcededPer90()) : null,
                hasOfficialStats ? summary.getPrevSeasonYear() : null,
                hasOfficialStats ? summary.getPrevSeasonMatches() : null,
                hasOfficialStats ? summary.getPrevSeasonMinutes() : null,
                resolveConfidence(stint, p),
                resolveDataSource(stint, p),
                resolveSourceNote(stint, p),
                p.isYouthPromoted(),
                p.getInjuryCountRecent(),
                p.getLastInjuryDate(),
                p.getLastInjuryReason(),
                p.getPhotoUrl()
        );
    }
}
