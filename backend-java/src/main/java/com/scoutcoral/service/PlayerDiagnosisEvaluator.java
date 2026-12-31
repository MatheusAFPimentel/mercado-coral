package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Position;
import com.scoutcoral.dto.PositionDiagnosisResponse.*;
import com.scoutcoral.dto.SquadPlayerDto;
import com.scoutcoral.service.PositionDiagnosisProfile.MetricSpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * SPEC-024: Evaluates individual players against a {@link PositionDiagnosisProfile}.
 *
 * <p>Data integrity guarantees:
 * <ul>
 *   <li>Strict {@code hasOfficialStats == true} guard for all metrics (including {@code goalsPer90},
 *       {@code assistsPer90}, and {@code goalInvolvementsPer90}) so absent stats never become {@code 0.00}.</li>
 *   <li>Composite metrics ({@code defActionsPer90}, {@code goalInvolvementsPer90}) require
 *       {@code hasOfficialStats == true} and both component terms non-null.</li>
 *   <li>Minimum 2026 sample of {@code 450} minutes is required to validate technical quality.</li>
 * </ul>
 */
@Component
public class PlayerDiagnosisEvaluator {

    public static final int DEFAULT_CURRENT_SEASON_YEAR = 2026;
    public static final int MIN_VALID_SAMPLE_MINUTES = 450;
    public static final int STARTER_MIN_MINUTES_CURRENT_SEASON = 900;
    public static final double STARTER_MIN_MINUTES_PCT_CURRENT_SEASON = 50.0;
    public static final int STARTER_CANDIDATE_PREV_SEASON_MINUTES = 1800;
    public static final int ROTATION_PREV_SEASON_MINUTES = 700;
    public static final int MEDICAL_ALERT_THRESHOLD = 2;
    public static final int AGE_LOAD_MONITOR_THRESHOLD = 34;

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
    private static final DateTimeFormatter CONTRACT_DATE_FMT = DateTimeFormatter.ofPattern("MM/yyyy");

    private final int currentSeasonYear;
    private final int previousSeasonYear;

    public PlayerDiagnosisEvaluator() {
        this(DEFAULT_CURRENT_SEASON_YEAR);
    }

    @Autowired
    public PlayerDiagnosisEvaluator(@Value("${scout.season.current-year:2026}") int currentSeasonYear) {
        this.currentSeasonYear = currentSeasonYear;
        this.previousSeasonYear = currentSeasonYear - 1;
    }

    public List<DiagnosedPlayerDto> evaluatePlayers(
            PositionDiagnosisProfile profile,
            List<SquadPlayerDto> primaryPlayers
    ) {
        if (primaryPlayers == null || primaryPlayers.isEmpty()) {
            return List.of();
        }
        return primaryPlayers.stream()
                .map(p -> evaluatePlayer(profile, p))
                .sorted(Comparator.comparingInt((DiagnosedPlayerDto p) -> hierarchySortRank(p.hierarchyRole()))
                        .thenComparing(DiagnosedPlayerDto::totalMinutes, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(DiagnosedPlayerDto::prevSeasonMinutes, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(DiagnosedPlayerDto::name))
                .toList();
    }

    public List<VersatilePlayerDto> evaluateVersatileCover(
            Position targetPosition,
            List<SquadPlayerDto> secondaryPlayers
    ) {
        if (secondaryPlayers == null || secondaryPlayers.isEmpty()) {
            return List.of();
        }
        return secondaryPlayers.stream()
                .filter(p -> p.primaryPosition() != targetPosition && p.secondaryPosition() == targetPosition)
                .sorted(Comparator.comparing(SquadPlayerDto::minutesPct, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(SquadPlayerDto::name))
                .map(p -> new VersatilePlayerDto(
                        p.playerId(),
                        p.name(),
                        p.primaryPosition(),
                        p.age(),
                        p.preferredFoot(),
                        p.hasOfficialStats() ? p.totalMinutes() : null,
                        p.hasOfficialStats() ? p.minutesPct() : null
                ))
                .toList();
    }

    public DiagnosedPlayerDto evaluatePlayer(PositionDiagnosisProfile profile, SquadPlayerDto p) {
        boolean hasOfficialStats = p.hasOfficialStats();
        boolean isStatsFromCurrentSeason = hasOfficialStats && (p.statsSeasonYear() == null || p.statsSeasonYear() >= currentSeasonYear);
        Integer totalMin = hasOfficialStats ? p.totalMinutes() : null;
        Double minPct = hasOfficialStats ? p.minutesPct() : null;
        boolean meetsSampleMinutes = isStatsFromCurrentSeason && totalMin != null && totalMin >= MIN_VALID_SAMPLE_MINUTES;

        Double avgRating = hasOfficialStats ? p.avgRating() : null;

        List<DiagnosisMetricDto> evaluatedMetrics = profile.metrics().stream()
                .map(spec -> {
                    Double value = extractMetricValue(spec.key(), p);
                    MetricTier tier = spec.classifyTier(value, meetsSampleMinutes);
                    return new DiagnosisMetricDto(
                            spec.key(),
                            spec.label(),
                            value,
                            spec.decimals(),
                            spec.suffix(),
                            tier
                    );
                })
                .toList();

        int filledTechMetricsCount = (int) evaluatedMetrics.stream()
                .filter(m -> m.value() != null)
                .count();
        boolean hasValidTechnicalSample = meetsSampleMinutes && filledTechMetricsCount >= 2;

        int solidOrRegularMetrics = (int) evaluatedMetrics.stream()
                .filter(m -> m.tier() == MetricTier.SOLID || m.tier() == MetricTier.REGULAR)
                .count();
        double starterRatingFloor = profile.ratingSpec().regularThreshold() + 0.20;
        boolean meetsStarterTech = (avgRating != null && avgRating >= starterRatingFloor) || solidOrRegularMetrics >= 2;

        HierarchyClassification hierarchy = classifyHierarchy(p, totalMin, minPct, meetsStarterTech);

        String contractDisplayLabel = buildContractDisplayLabel(
                p.availabilityStatus(),
                p.contractUntil(),
                p.contractMonthsRemaining()
        );
        boolean medicalAlert = p.injuryCountRecent() >= MEDICAL_ALERT_THRESHOLD;
        boolean ageLoadMonitor = p.age() != null && p.age() >= AGE_LOAD_MONITOR_THRESHOLD;

        return new DiagnosedPlayerDto(
                p.playerId(),
                p.name(),
                p.photoUrl(),
                p.shirtNumber(),
                p.age(),
                p.preferredFoot(),
                p.heightCm(),
                p.secondaryPosition(),
                p.youthPromoted(),
                hierarchy.role(),
                hierarchy.label(),
                hierarchy.reason(),
                p.competitionName(),
                p.seasonYear(),
                p.statsSeasonYear(),
                p.statsCompetitionName(),
                hasOfficialStats,
                hasValidTechnicalSample,
                hasOfficialStats ? p.matchesPlayed() : null,
                hasOfficialStats ? p.matchesStarted() : null,
                totalMin,
                minPct,
                hasOfficialStats ? p.prevSeasonYear() : null,
                hasOfficialStats ? p.prevSeasonMatches() : null,
                hasOfficialStats ? p.prevSeasonMinutes() : null,
                avgRating,
                evaluatedMetrics,
                p.availabilityStatus(),
                p.contractUntil(),
                p.contractMonthsRemaining(),
                contractDisplayLabel,
                p.injuryCountRecent(),
                p.lastInjuryDate(),
                p.lastInjuryReason(),
                medicalAlert,
                ageLoadMonitor,
                p.dataConfidence() != null ? p.dataConfidence() : DataConfidence.UNAVAILABLE,
                p.dataSource(),
                p.sourceNote(),
                List.of()
        );
    }

    static Double extractMetricValue(String metricKey, SquadPlayerDto p) {
        if (!p.hasOfficialStats()) {
            return null;
        }
        return switch (metricKey) {
            case "avgRating" -> p.avgRating();
            case "savesPer90" -> p.savesPer90();
            case "passAccuracy" -> p.passAccuracy();
            case "duelsWonPct" -> p.duelsWonPct();
            case "keyPassesPer90" -> p.keyPassesPer90();
            case "dribblesPer90" -> p.dribblesPer90();
            case "shotsOnTargetPer90" -> p.shotsOnTargetPer90();
            case "goalsConcededPer90" -> p.goalsConcededPer90();
            case "goalsPer90" -> p.goalsPer90();
            case "assistsPer90" -> p.assistsPer90();
            case "defActionsPer90" -> computeDefActionsPer90(true, p.tacklesPer90(), p.interceptionsPer90());
            case "goalInvolvementsPer90" -> computeGoalInvolvementsPer90(true, p.goalsPer90(), p.assistsPer90());
            default -> throw new IllegalArgumentException("Unsupported diagnosis metric key: " + metricKey);
        };
    }

    static Double computeDefActionsPer90(boolean hasOfficialStats, Double tacklesPer90, Double interceptionsPer90) {
        if (!hasOfficialStats || tacklesPer90 == null || interceptionsPer90 == null) {
            return null;
        }
        return Math.round((tacklesPer90 + interceptionsPer90) * 100.0) / 100.0;
    }

    static Double computeGoalInvolvementsPer90(boolean hasOfficialStats, Double goalsPer90, Double assistsPer90) {
        if (!hasOfficialStats || goalsPer90 == null || assistsPer90 == null) {
            return null;
        }
        return Math.round((goalsPer90 + assistsPer90) * 100.0) / 100.0;
    }

    private record HierarchyClassification(HierarchyRole role, String label, String reason) {}

    private HierarchyClassification classifyHierarchy(
            SquadPlayerDto p,
            Integer totalMin,
            Double minPct,
            boolean meetsStarterTech
    ) {
        if (p.youthPromoted()) {
            return new HierarchyClassification(
                    HierarchyRole.RESERVE_OR_YOUTH,
                    "Reserva / Base Sub-20",
                    "Promovido da Base Sub-20 sem minutagem profissional consolidada."
            );
        }

        int rawMin = totalMin != null ? totalMin : 0;
        double rawPct = minPct != null ? minPct : 0.0;
        boolean isStatsCurrentSeason = p.statsSeasonYear() == null || p.statsSeasonYear() >= currentSeasonYear;
        int minCurrentSeason = isStatsCurrentSeason ? rawMin : 0;
        double pctCurrentSeason = isStatsCurrentSeason ? rawPct : 0.0;
        int prevMin = p.hasOfficialStats() && p.prevSeasonMinutes() != null ? p.prevSeasonMinutes() : 0;
        if (!isStatsCurrentSeason && Integer.valueOf(previousSeasonYear).equals(p.statsSeasonYear())) {
            prevMin = Math.max(prevMin, rawMin);
        }
        int prevYear = p.hasOfficialStats() && p.prevSeasonYear() != null ? p.prevSeasonYear() : previousSeasonYear;

        boolean strongCurrentStarterRate = p.matchesPlayed() != null
                && p.matchesPlayed() >= 10
                && p.matchesStarted() != null
                && ((double) p.matchesStarted() / p.matchesPlayed()) >= 0.70;
        boolean meetsStarterMinutesPct = pctCurrentSeason >= STARTER_MIN_MINUTES_PCT_CURRENT_SEASON
                || (pctCurrentSeason >= 45.0 && (strongCurrentStarterRate || prevMin >= STARTER_CANDIDATE_PREV_SEASON_MINUTES));

        if (minCurrentSeason >= STARTER_MIN_MINUTES_CURRENT_SEASON
                && meetsStarterMinutesPct
                && meetsStarterTech) {
            return new HierarchyClassification(
                    HierarchyRole.STARTER,
                    "Titular",
                    String.format(
                            PT_BR,
                            "Titular em %d (%,d min · %.0f%%) com entrega técnica validada.",
                            currentSeasonYear,
                            minCurrentSeason,
                            pctCurrentSeason
                    )
            );
        }

        if (prevMin >= STARTER_CANDIDATE_PREV_SEASON_MINUTES) {
            String reason = minCurrentSeason >= MIN_VALID_SAMPLE_MINUTES
                    ? String.format(
                            PT_BR,
                            "Minutagem parcial em %d (%,d min), com lastro alto em %d (%,d min).",
                            currentSeasonYear,
                            minCurrentSeason,
                            prevYear,
                            prevMin
                    )
                    : String.format(
                            PT_BR,
                            "Amostra curta em %d (%,d min), mas lastro alto em %d (%,d min).",
                            currentSeasonYear,
                            minCurrentSeason,
                            prevYear,
                            prevMin
                    );
            return new HierarchyClassification(
                    HierarchyRole.STARTER_CANDIDATE_PREV_SEASON,
                    "Candidato a Titular (lastro " + prevYear + ")",
                    reason
            );
        }

        if (minCurrentSeason >= MIN_VALID_SAMPLE_MINUTES || prevMin >= ROTATION_PREV_SEASON_MINUTES) {
            String reason = minCurrentSeason >= MIN_VALID_SAMPLE_MINUTES
                    ? String.format(PT_BR, "Opção de rotação profissional (%,d min em %d).", minCurrentSeason, currentSeasonYear)
                    : String.format(PT_BR, "Opção de rotação pelo lastro de %d (%,d min).", prevYear, prevMin);
            return new HierarchyClassification(
                    HierarchyRole.ROTATION,
                    "Rotação",
                    reason
            );
        }

        return new HierarchyClassification(
                HierarchyRole.RESERVE_OR_YOUTH,
                "Reserva (baixa minutagem)",
                minCurrentSeason > 0
                        ? String.format(PT_BR, "Amostra curta em %d (%,d min < 450') e sem lastro forte em %d.", currentSeasonYear, minCurrentSeason, prevYear)
                        : String.format(PT_BR, "Sem minutagem oficial suficiente em %d/%d para sustentar rotação imediata.", previousSeasonYear, currentSeasonYear)
        );
    }

    private static String buildContractDisplayLabel(
            AvailabilityStatus status,
            LocalDate contractUntil,
            Integer monthsRemaining
    ) {
        if (status == AvailabilityStatus.FREE_AGENT) {
            return "Livre no mercado";
        }
        if (contractUntil == null) {
            return "Contrato não informado";
        }
        String formattedDate = contractUntil.format(CONTRACT_DATE_FMT);
        if (status == AvailabilityStatus.EXPIRING || (monthsRemaining != null && monthsRemaining <= 6)) {
            return monthsRemaining != null
                    ? "Vence em " + formattedDate + " (" + monthsRemaining + "m)"
                    : "Fim de contrato (" + formattedDate + ")";
        }
        if (status == AvailabilityStatus.LOAN) {
            return "Empréstimo até " + formattedDate;
        }
        return "Contrato até " + formattedDate;
    }

    private static int hierarchySortRank(HierarchyRole role) {
        return switch (role) {
            case STARTER -> 0;
            case STARTER_CANDIDATE_PREV_SEASON -> 1;
            case ROTATION -> 2;
            case RESERVE_OR_YOUTH -> 3;
        };
    }
}
