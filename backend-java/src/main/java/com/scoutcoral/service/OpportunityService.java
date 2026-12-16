package com.scoutcoral.service;

import com.scoutcoral.domain.Club;
import com.scoutcoral.domain.OpportunityTier;
import com.scoutcoral.domain.Player;
import com.scoutcoral.domain.PlayerSeasonSummary;
import com.scoutcoral.domain.PlayerStint;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;
import com.scoutcoral.domain.ShortlistStatus;
import com.scoutcoral.dto.OpportunityPlayerDto;
import com.scoutcoral.dto.OpportunityResponse;
import com.scoutcoral.dto.PositionGapDto;
import com.scoutcoral.dto.SquadAnalysisResponse;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.ClubRepository;
import com.scoutcoral.repository.PlayerSeasonSummaryRepository;
import com.scoutcoral.repository.PlayerStintRepository;
import com.scoutcoral.repository.ScoutingShortlistRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class OpportunityService {

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

    private final ClubRepository clubRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ScoutingShortlistRepository shortlistRepository;
    private final SquadAnalysisService squadAnalysisService;

    public OpportunityService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ScoutingShortlistRepository shortlistRepository,
            SquadAnalysisService squadAnalysisService
    ) {
        this.clubRepository = clubRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.shortlistRepository = shortlistRepository;
        this.squadAnalysisService = squadAnalysisService;
    }

    @Transactional(readOnly = true)
    public OpportunityResponse findOpportunities(
            Long clubId,
            OpportunityTier tier,
            Position position,
            Integer maxAge,
            Boolean onlyClubNeeds,
            int limit,
            Long currentUserId
    ) {
        Club targetClub = clubRepository.findById(clubId)
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + clubId));

        OpportunityTier effectiveTier = tier != null ? tier : OpportunityTier.SERIE_A_LOAN;
        SquadAnalysisResponse squadAnalysis = squadAnalysisService.analyzeClubSquad(clubId);
        Set<Position> clubNeedPositions = squadAnalysis.positionGaps().stream()
                .filter(gap -> gap.gapSeverity() == Priority.HIGH || gap.gapSeverity() == Priority.MEDIUM)
                .map(PositionGapDto::position)
                .collect(Collectors.toSet());

        List<PlayerStint> stints = stintRepository.findByCompetitionTierAndSeasonYearExcludingClub(
                effectiveTier.getTierLevel(),
                effectiveTier.getSeasonYear(),
                clubId
        );
        Map<String, PlayerSeasonSummary> summaryIndex = PlayerMetricsMapper.indexSummaries(
                summaryRepository.findByCompetitionTierAndSeasonYear(
                        effectiveTier.getTierLevel(),
                        effectiveTier.getSeasonYear()
                )
        );

        Map<Long, ShortlistStatus> shortlistByPlayer = new HashMap<>();
        if (currentUserId != null) {
            shortlistRepository.findByUserIdAndClubId(currentUserId, clubId)
                    .forEach(ss -> shortlistByPlayer.putIfAbsent(ss.getPlayer().getId(), ss.getStatus()));
        }

        LocalDate today = LocalDate.now();
        boolean filterOnlyNeeds = Boolean.TRUE.equals(onlyClubNeeds);

        List<OpportunityPlayerDto> evaluated = stints.stream()
                .map(stint -> {
                    Player p = stint.getPlayer();
                    PlayerSeasonSummary summary = summaryIndex.get(PlayerMetricsMapper.summaryKey(
                            p.getId(), stint.getClub().getId(), stint.getSeason().getId()
                    ));
                    if (summary == null || summary.getTotalMinutes() <= 0) {
                        return null;
                    }
                    if (effectiveTier == OpportunityTier.SERIE_C_STANDOUT
                            && (summary.getMinutesPct() == null || summary.getMinutesPct().doubleValue() < 55.0)) {
                        return null;
                    }
                    Integer age = PlayerMetricsMapper.computeAge(p.getBirthDate(), today);
                    if (position != null && p.getPrimaryPosition() != position && p.getSecondaryPosition() != position) {
                        return null;
                    }
                    if (maxAge != null && (age == null || age > maxAge)) {
                        return null;
                    }
                    boolean fitsClubNeed = clubNeedPositions.contains(p.getPrimaryPosition())
                            || (p.getSecondaryPosition() != null && clubNeedPositions.contains(p.getSecondaryPosition()));
                    if (filterOnlyNeeds && !fitsClubNeed) {
                        return null;
                    }

                    double score = computeOpportunityScore(effectiveTier, p.getPrimaryPosition(), age, summary, fitsClubNeed);
                    String tag = resolveOpportunityTag(effectiveTier, age);
                    String reason = buildOpportunityReason(effectiveTier, stint, summary);

                    return new OpportunityPlayerDto(
                            p.getId(),
                            p.getName(),
                            age,
                            p.getPrimaryPosition(),
                            p.getSecondaryPosition(),
                            stint.getClub().getName(),
                            stint.getClub().getShortName(),
                            stint.getSeason().getCompetition().getName(),
                            stint.getSeason().getSeasonYear(),
                            summary.getMatchesPlayed(),
                            summary.getMatchesStarted(),
                            summary.getTotalMinutes(),
                            summary.getMinutesPct().doubleValue(),
                            summary.getGoals(),
                            summary.getAssists(),
                            summary.getGoalsPer90().doubleValue(),
                            summary.getAssistsPer90().doubleValue(),
                            PlayerMetricsMapper.toDouble(summary.getAvgRating()),
                            PlayerMetricsMapper.toDouble(summary.getShotsOnTargetPer90()),
                            PlayerMetricsMapper.toDouble(summary.getKeyPassesPer90()),
                            PlayerMetricsMapper.toDouble(summary.getPassAccuracy()),
                            PlayerMetricsMapper.toDouble(summary.getTacklesPer90()),
                            PlayerMetricsMapper.toDouble(summary.getInterceptionsPer90()),
                            PlayerMetricsMapper.toDouble(summary.getDuelsWonPct()),
                            PlayerMetricsMapper.toDouble(summary.getDribblesPer90()),
                            PlayerMetricsMapper.toDouble(summary.getSavesPer90()),
                            score,
                            tag,
                            reason,
                            fitsClubNeed,
                            PlayerMetricsMapper.resolveConfidence(stint, p),
                            PlayerMetricsMapper.resolveDataSource(stint, p),
                            PlayerMetricsMapper.resolveSourceNote(stint, p),
                            shortlistByPlayer.get(p.getId())
                    );
                })
                .filter(dto -> dto != null)
                .sorted(Comparator.comparingDouble(OpportunityPlayerDto::opportunityScore).reversed()
                        .thenComparing(OpportunityPlayerDto::avgRating, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparingInt(OpportunityPlayerDto::totalMinutes).reversed()
                        .thenComparing(OpportunityPlayerDto::name))
                .toList();

        int effectiveLimit = Math.max(1, Math.min(limit, 50));
        List<OpportunityPlayerDto> limited = evaluated.stream().limit(effectiveLimit).toList();

        return new OpportunityResponse(
                PlayerMetricsMapper.toClubSummary(targetClub),
                effectiveTier,
                effectiveTier.getTierLabel(),
                effectiveTier.getSeasonLabel(),
                evaluated.size(),
                limited
        );
    }

    double computeOpportunityScore(
            OpportunityTier tier,
            Position position,
            Integer age,
            PlayerSeasonSummary summary,
            boolean fitsClubNeed
    ) {
        double rawScore = tier == OpportunityTier.SERIE_A_LOAN
                ? computeSerieALoanScore(position, age, summary, fitsClubNeed)
                : computeSerieCStandoutScore(position, age, summary, fitsClubNeed);
        double clamped = Math.max(0.0, Math.min(100.0, rawScore));
        return Math.round(clamped * 10.0) / 10.0;
    }

    private double computeSerieALoanScore(
            Position position,
            Integer age,
            PlayerSeasonSummary summary,
            boolean fitsClubNeed
    ) {
        // 1. Juventude (até 30 pts — Sub-24 ganha bônus máximo)
        double agePoints;
        if (age == null) {
            agePoints = 12.0;
        } else if (age <= 22) {
            agePoints = 30.0;
        } else if (age <= 24) {
            agePoints = 27.0;
        } else if (age <= 26) {
            agePoints = 18.0;
        } else if (age <= 29) {
            agePoints = 10.0;
        } else {
            agePoints = 4.0;
        }

        // 2. Qualidade técnica: avg_rating + KPIs modernos na função (até 35 pts)
        double qualityPoints = computeQualityPoints(position, summary, 35.0);

        // 3. Faixa ideal de minutagem: 15%–40% = sem espaço mas pronto (até 25 pts)
        double minPct = summary.getMinutesPct().doubleValue();
        double minutesPoints;
        if (minPct >= 15.0 && minPct <= 40.0) {
            minutesPoints = 25.0;
        } else if (minPct < 15.0) {
            minutesPoints = 14.0 + (minPct / 15.0) * 9.0;
        } else {
            minutesPoints = Math.max(12.0, 25.0 - ((minPct - 40.0) * 1.0));
        }

        // 4. Bônus se atende carência HIGH/MEDIUM do clube alvo (10 pts)
        double needBonus = fitsClubNeed ? 10.0 : 0.0;

        return agePoints + qualityPoints + minutesPoints + needBonus;
    }

    private double computeSerieCStandoutScore(
            Position position,
            Integer age,
            PlayerSeasonSummary summary,
            boolean fitsClubNeed
    ) {
        // 1. Alta minutagem / titularidade consolidada (até 30 pts)
        double minPct = summary.getMinutesPct().doubleValue();
        double minutesPoints = Math.min(30.0, Math.max(10.0, ((minPct - 50.0) / 50.0) * 20.0 + 10.0));

        // 2. Alta produção / KPIs na função + avg_rating (até 40 pts)
        double qualityPoints = computeQualityPoints(position, summary, 40.0);

        // 3. Idade competitiva (até 20 pts)
        double agePoints;
        if (age == null) {
            agePoints = 10.0;
        } else if (age <= 24) {
            agePoints = 20.0;
        } else if (age <= 27) {
            agePoints = 17.0;
        } else if (age <= 30) {
            agePoints = 12.0;
        } else {
            agePoints = 6.0;
        }

        // 4. Bônus se atende carência HIGH/MEDIUM do clube alvo (10 pts)
        double needBonus = fitsClubNeed ? 10.0 : 0.0;

        return minutesPoints + qualityPoints + agePoints + needBonus;
    }

    private double computeQualityPoints(Position position, PlayerSeasonSummary summary, double maxPoints) {
        Double rating = PlayerMetricsMapper.toDouble(summary.getAvgRating());
        double ratingNorm = rating != null
                ? clamp01((rating - 5.8) / 1.7)
                : 0.45;

        double kpiNorm = computePositionKpiNorm(position, summary);
        double combined = (ratingNorm * 0.55) + (kpiNorm * 0.45);
        return combined * maxPoints;
    }

    private double computePositionKpiNorm(Position position, PlayerSeasonSummary s) {
        double g90 = s.getGoalsPer90().doubleValue();
        double a90 = s.getAssistsPer90().doubleValue();
        double sot = orZero(PlayerMetricsMapper.toDouble(s.getShotsOnTargetPer90()));
        double kp = orZero(PlayerMetricsMapper.toDouble(s.getKeyPassesPer90()));
        double pass = orZero(PlayerMetricsMapper.toDouble(s.getPassAccuracy()));
        double tkl = orZero(PlayerMetricsMapper.toDouble(s.getTacklesPer90()));
        double intr = orZero(PlayerMetricsMapper.toDouble(s.getInterceptionsPer90()));
        double duels = orZero(PlayerMetricsMapper.toDouble(s.getDuelsWonPct()));
        double drib = orZero(PlayerMetricsMapper.toDouble(s.getDribblesPer90()));
        double saves = orZero(PlayerMetricsMapper.toDouble(s.getSavesPer90()));

        return switch (position) {
            case GOL -> clamp01((saves / 4.0) * 0.70 + (pass / 85.0) * 0.30);
            case ZAG -> clamp01((duels / 70.0) * 0.40 + ((tkl + intr) / 3.5) * 0.40 + (pass / 90.0) * 0.20);
            case LAT -> clamp01(((tkl + intr) / 3.5) * 0.40 + (kp / 1.8) * 0.30 + (duels / 60.0) * 0.30);
            case VOL -> clamp01(((tkl + intr) / 4.0) * 0.45 + (pass / 90.0) * 0.30 + (duels / 65.0) * 0.25);
            case MEI -> clamp01((kp / 2.2) * 0.35 + ((g90 + a90) / 0.55) * 0.35 + (pass / 88.0) * 0.15 + (drib / 2.0) * 0.15);
            case PON -> clamp01(((g90 + a90) / 0.60) * 0.45 + (drib / 2.5) * 0.30 + (kp / 1.8) * 0.25);
            case ATA -> clamp01(((g90 + a90) / 0.65) * 0.55 + (sot / 1.5) * 0.30 + (duels / 55.0) * 0.15);
        };
    }

    private String resolveOpportunityTag(OpportunityTier tier, Integer age) {
        if (tier == OpportunityTier.SERIE_A_LOAN) {
            return (age != null && age <= 24) ? "Empréstimo Sub-24" : "Pouco espaço na Série A";
        }
        return "Destaque Série C 2025";
    }

    private String buildOpportunityReason(OpportunityTier tier, PlayerStint stint, PlayerSeasonSummary summary) {
        String clubName = stint.getClub().getName();
        double minPct = summary.getMinutesPct().doubleValue();
        int minutes = summary.getTotalMinutes();
        int matches = summary.getMatchesPlayed();
        Double rating = PlayerMetricsMapper.toDouble(summary.getAvgRating());

        if (tier == OpportunityTier.SERIE_A_LOAN) {
            if (rating != null) {
                return String.format(
                        PT_BR,
                        "Jogou %.0f%% dos minutos (%d min em %dJ) pelo %s na Série A 2026 com nota %.2f — bom perfil de empréstimo.",
                        minPct, minutes, matches, clubName, rating
                );
            }
            return String.format(
                    PT_BR,
                    "Jogou apenas %.0f%% dos minutos (%d min em %dJ) pelo %s na Série A 2026 — sem espaço na elite.",
                    minPct, minutes, matches, clubName
            );
        }

        int goals = summary.getGoals();
        int assists = summary.getAssists();
        if (goals + assists > 0) {
            String ratingSuffix = rating != null ? String.format(PT_BR, " e nota %.2f", rating) : "";
            return String.format(
                    PT_BR,
                    "Titular consolidado na Série C 2025 pelo %s (%.0f%% dos minutos, %dJ, %dG/%dA%s).",
                    clubName, minPct, matches, goals, assists, ratingSuffix
            );
        }
        String ratingSuffix = rating != null ? String.format(PT_BR, " com nota %.2f", rating) : "";
        return String.format(
                PT_BR,
                "Titular consolidado na Série C 2025 pelo %s (%.0f%% dos minutos, %d min em %dJ%s).",
                clubName, minPct, minutes, matches, ratingSuffix
        );
    }

    private double clamp01(double value) {
        return Math.max(0.0, Math.min(1.0, value));
    }

    private double orZero(Double value) {
        return value != null ? value : 0.0;
    }
}
