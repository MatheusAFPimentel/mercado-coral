package com.scoutcoral.service;

import com.scoutcoral.domain.*;
import com.scoutcoral.dto.RecommendedPlayerDto;
import com.scoutcoral.dto.ScoutingRecommendationResponse;
import com.scoutcoral.exception.BusinessRuleException;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class ScoutingRecommendationService {

    private static final double RELIABLE_MINUTES_THRESHOLD = 45.0;

    public record SectorContext(
            int reliableCount,
            Double sectorAvgAge,
            boolean sectorHasLeftFooted,
            String benchmarkPlayerName,
            Double benchmarkMinutesPct,
            Double benchmarkProductionScore
    ) {
        public static SectorContext empty() {
            return new SectorContext(0, null, false, null, null, null);
        }
    }

    private final ClubRepository clubRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ScoutingShortlistRepository shortlistRepository;
    private final FitScoreCalculator fitScoreCalculator;

    public ScoutingRecommendationService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ScoutingShortlistRepository shortlistRepository,
            FitScoreCalculator fitScoreCalculator
    ) {
        this.clubRepository = clubRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.shortlistRepository = shortlistRepository;
        this.fitScoreCalculator = fitScoreCalculator;
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            int limit
    ) {
        Club targetClub = clubRepository.findById(targetClubId)
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + targetClubId));

        int effectiveMaxSalary = maxSalaryTier != null ? maxSalaryTier : Math.min(5, targetClub.getBudgetTier() + 1);
        int effectiveMaxAge = maxAge != null ? maxAge : 29;
        double effectiveMinMinutes = minMinutesPct != null ? minMinutesPct : 20.0;
        ScoutingProfile effectiveProfile = profile != null ? profile : ScoutingProfile.BALANCED;
        boolean onlyPreContract = Boolean.TRUE.equals(preContractOnly);
        String normalizedCompFilter = competitionName != null && !competitionName.isBlank()
                ? competitionName.trim().toLowerCase(Locale.ROOT)
                : null;

        if (effectiveMaxSalary < 1 || effectiveMaxSalary > 5) {
            throw new BusinessRuleException("maxSalaryTier deve estar entre 1 e 5.");
        }
        int effectiveLimit = Math.max(1, Math.min(50, limit));

        List<PlayerStint> clubSquadStints = stintRepository.findCurrentSquadByClubId(targetClubId);
        List<PlayerStint> marketStints = stintRepository.findMarketCandidatesExcludingClub(targetClubId);

        List<PlayerStint> positionMatches = marketStints.stream()
                .filter(stint -> matchesPosition(stint.getPlayer(), position))
                .filter(stint -> matchesPreferredFoot(stint.getPlayer(), preferredFoot))
                .filter(stint -> availabilityFilter == null || stint.getAvailabilityStatus() == availabilityFilter)
                .filter(stint -> matchesCompetition(stint, normalizedCompFilter))
                .filter(stint -> !onlyPreContract || isPreContractStint(stint))
                .toList();

        // Fetch only summaries for the target club's squad and the filtered market candidates
        Set<Long> relevantPlayerIds = new HashSet<>();
        for (PlayerStint s : clubSquadStints) {
            relevantPlayerIds.add(s.getPlayer().getId());
        }
        for (PlayerStint s : positionMatches) {
            relevantPlayerIds.add(s.getPlayer().getId());
        }
        Map<String, PlayerSeasonSummary> summaryIndex = relevantPlayerIds.isEmpty()
                ? Map.of()
                : PlayerMetricsMapper.indexSummaries(summaryRepository.findCurrentByPlayerIdIn(relevantPlayerIds));

        Map<Long, ShortlistStatus> shortlistByPlayer = shortlistRepository.findByClubId(targetClubId).stream()
                .collect(Collectors.toMap(
                        ss -> ss.getPlayer().getId(),
                        ScoutingShortlist::getStatus,
                        (a, b) -> a
                ));

        LocalDate today = LocalDate.now();
        int targetClubTier = resolveTargetClubTier(targetClub, clubSquadStints);
        Map<Position, SectorContext> sectorCache = new EnumMap<>(Position.class);

        List<RecommendedPlayerDto> ranked = positionMatches.stream()
                .map(stint -> {
                    Position evalPos = position != null ? position : stint.getPlayer().getPrimaryPosition();
                    SectorContext sector = sectorCache.computeIfAbsent(
                            evalPos,
                            p -> buildSectorContext(p, clubSquadStints, summaryIndex, null, today)
                    );
                    return evaluateCandidate(
                            stint,
                            summaryIndex.get(PlayerMetricsMapper.summaryKey(
                                    stint.getPlayer().getId(), stint.getClub().getId(), stint.getSeason().getId()
                            )),
                            evalPos,
                            effectiveMaxSalary,
                            effectiveMaxAge,
                            effectiveProfile,
                            targetClubTier,
                            sector,
                            shortlistByPlayer.get(stint.getPlayer().getId()),
                            today
                    );
                })
                .filter(dto -> dto.age() <= effectiveMaxAge)
                .filter(dto -> dto.minutesPct() >= effectiveMinMinutes)
                .filter(dto -> dto.salaryTierEstimate() <= effectiveMaxSalary)
                .sorted(Comparator.comparingDouble(RecommendedPlayerDto::fitScore).reversed()
                        .thenComparing(Comparator.comparingDouble(RecommendedPlayerDto::minutesPct).reversed()))
                .limit(effectiveLimit)
                .toList();

        return new ScoutingRecommendationResponse(
                PlayerMetricsMapper.toClubSummary(targetClub),
                position,
                effectiveProfile,
                effectiveMaxSalary,
                effectiveMaxAge,
                effectiveMinMinutes,
                positionMatches.size(),
                ranked
        );
    }

    public int resolveTargetClubTier(Club targetClub, List<PlayerStint> clubSquadStints) {
        return clubSquadStints.stream()
                .map(s -> s.getSeason().getCompetition().getTierLevel())
                .filter(Objects::nonNull)
                .min(Integer::compareTo)
                .orElse(targetClub.getBudgetTier() >= 2 ? 2 : 4);
    }

    public SectorContext buildSectorContext(
            Position position,
            List<PlayerStint> clubSquadStints,
            Map<String, PlayerSeasonSummary> summaryIndex,
            Long excludePlayerId,
            LocalDate today
    ) {
        List<PlayerStint> sectorStints = clubSquadStints.stream()
                .filter(stint -> excludePlayerId == null || !stint.getPlayer().getId().equals(excludePlayerId))
                .filter(stint -> stint.getPlayer().getPrimaryPosition() == position
                        || stint.getPlayer().getSecondaryPosition() == position)
                .toList();

        if (sectorStints.isEmpty()) {
            return SectorContext.empty();
        }

        int reliableCount = 0;
        double ageSum = 0.0;
        boolean hasLeftFooted = false;
        PlayerStint benchmarkStint = null;
        PlayerSeasonSummary benchmarkSummary = null;
        double bestMinutesPct = -1.0;

        for (PlayerStint stint : sectorStints) {
            Player p = stint.getPlayer();
            ageSum += PlayerMetricsMapper.computeAge(p.getBirthDate(), today);
            if (p.getPreferredFoot() == Foot.LEFT || p.getPreferredFoot() == Foot.BOTH) {
                hasLeftFooted = true;
            }
            PlayerSeasonSummary summary = summaryIndex.get(PlayerMetricsMapper.summaryKey(
                    p.getId(), stint.getClub().getId(), stint.getSeason().getId()
            ));
            double minPct = summary != null ? summary.getMinutesPct().doubleValue() : 0.0;
            if (minPct >= RELIABLE_MINUTES_THRESHOLD) {
                reliableCount++;
            }
            if (minPct > bestMinutesPct) {
                bestMinutesPct = minPct;
                benchmarkStint = stint;
                benchmarkSummary = summary;
            }
        }

        double sectorAvgAge = FitScoreCalculator.round2(ageSum / sectorStints.size());
        String benchmarkName = benchmarkStint != null ? benchmarkStint.getPlayer().getName() : null;
        Double benchmarkMinutesPct = benchmarkStint != null ? FitScoreCalculator.round2(bestMinutesPct) : null;
        Double benchmarkProd = null;
        if (benchmarkStint != null) {
            double g90 = benchmarkSummary != null ? benchmarkSummary.getGoalsPer90().doubleValue() : 0.0;
            double a90 = benchmarkSummary != null ? benchmarkSummary.getAssistsPer90().doubleValue() : 0.0;
            double c90 = benchmarkSummary != null ? benchmarkSummary.getCardsPer90().doubleValue() : 0.0;
            double consistency = benchmarkSummary != null ? benchmarkSummary.getConsistencyScore().doubleValue() : 0.0;
            benchmarkProd = FitScoreCalculator.round2(
                    fitScoreCalculator.calculateBaseProductionScore(position, g90, a90, c90, consistency)
            );
        }

        return new SectorContext(
                reliableCount,
                sectorAvgAge,
                hasLeftFooted,
                benchmarkName,
                benchmarkMinutesPct,
                benchmarkProd
        );
    }

    public RecommendedPlayerDto evaluateCandidate(
            PlayerStint stint,
            PlayerSeasonSummary summary,
            Position targetPosition,
            int maxSalaryTier,
            int maxAge,
            ScoutingProfile profile,
            int targetClubTier,
            SectorContext sectorContext,
            ShortlistStatus shortlistStatus,
            LocalDate today
    ) {
        Player player = stint.getPlayer();
        int age = PlayerMetricsMapper.computeAge(player.getBirthDate(), today);
        int totalMinutes = summary != null ? summary.getTotalMinutes() : 0;
        double minutesPct = summary != null ? summary.getMinutesPct().doubleValue() : 0.0;
        double g90 = summary != null ? summary.getGoalsPer90().doubleValue() : 0.0;
        double a90 = summary != null ? summary.getAssistsPer90().doubleValue() : 0.0;
        double c90 = summary != null ? summary.getCardsPer90().doubleValue() : 0.0;
        double consistency = summary != null ? summary.getConsistencyScore().doubleValue() : 0.0;
        int candidateCompTier = stint.getSeason().getCompetition().getTierLevel();
        boolean isSecondaryMatch = player.getPrimaryPosition() != targetPosition
                && player.getSecondaryPosition() == targetPosition;

        SectorContext ctx = sectorContext != null ? sectorContext : SectorContext.empty();
        double candidateAdjustedProd25 = fitScoreCalculator.calculateAdjustedProduction25(
                targetPosition, totalMinutes, g90, a90, c90, consistency, candidateCompTier, targetClubTier
        );

        Double deltaMinutesPct = ctx.benchmarkMinutesPct() != null
                ? FitScoreCalculator.round2(minutesPct - ctx.benchmarkMinutesPct())
                : null;
        Double deltaProductionScore = ctx.benchmarkProductionScore() != null
                ? FitScoreCalculator.round2(candidateAdjustedProd25 - ctx.benchmarkProductionScore())
                : null;
        Double deltaAge = ctx.sectorAvgAge() != null
                ? FitScoreCalculator.round2(age - ctx.sectorAvgAge())
                : null;

        SquadRoleTag squadRoleTag = classifySquadRole(ctx.reliableCount(), deltaProductionScore, minutesPct);

        FitScoreCalculator.FitScoreResult scoreResult = fitScoreCalculator.calculate(
                new FitScoreCalculator.FitScoreInput(
                        targetPosition,
                        age,
                        maxAge,
                        minutesPct,
                        totalMinutes,
                        g90,
                        a90,
                        c90,
                        consistency,
                        stint.getAvailabilityStatus(),
                        stint.getSalaryTierEstimate(),
                        maxSalaryTier,
                        candidateCompTier,
                        targetClubTier,
                        profile,
                        isSecondaryMatch,
                        ctx.sectorAvgAge(),
                        ctx.sectorHasLeftFooted(),
                        player.getPreferredFoot(),
                        deltaProductionScore
                )
        );

        Integer contractMonthsRemaining = PlayerMetricsMapper.computeContractMonthsRemaining(stint.getContractUntil());
        boolean preContractEligible = PlayerMetricsMapper.isPreContractEligible(
                stint.getAvailabilityStatus(), contractMonthsRemaining
        );

        return new RecommendedPlayerDto(
                player.getId(),
                player.getName(),
                age,
                player.getPrimaryPosition(),
                player.getSecondaryPosition(),
                player.getPreferredFoot(),
                player.getHeightCm(),
                stint.getClub().getName(),
                stint.getClub().getShortName(),
                stint.getSeason().getCompetition().getName(),
                candidateCompTier,
                stint.getAvailabilityStatus(),
                stint.getContractUntil(),
                contractMonthsRemaining,
                preContractEligible,
                stint.getSalaryTierEstimate(),
                summary != null ? summary.getMatchesPlayed() : 0,
                totalMinutes,
                minutesPct,
                summary != null ? summary.getGoals() : 0,
                summary != null ? summary.getAssists() : 0,
                g90,
                a90,
                c90,
                consistency,
                scoreResult.totalScore(),
                scoreResult.breakdown(),
                squadRoleTag,
                ctx.benchmarkPlayerName(),
                deltaMinutesPct,
                deltaProductionScore,
                deltaAge,
                shortlistStatus
        );
    }

    private SquadRoleTag classifySquadRole(int reliableCount, Double deltaProduction, double minutesPct) {
        if (reliableCount == 0 || (deltaProduction != null && deltaProduction >= 2.0 && minutesPct >= 55.0)) {
            return SquadRoleTag.STARTER;
        }
        if (minutesPct >= 45.0 && (deltaProduction == null || deltaProduction >= -2.0)) {
            return SquadRoleTag.CONTENDER;
        }
        return SquadRoleTag.DEPTH;
    }

    private boolean matchesPosition(Player player, Position position) {
        if (position == null) {
            return true;
        }
        return player.getPrimaryPosition() == position || player.getSecondaryPosition() == position;
    }

    private boolean matchesPreferredFoot(Player player, Foot preferredFoot) {
        if (preferredFoot == null) {
            return true;
        }
        if (player.getPreferredFoot() == null) {
            return false;
        }
        if (preferredFoot == Foot.BOTH) {
            return player.getPreferredFoot() == Foot.BOTH;
        }
        return player.getPreferredFoot() == preferredFoot || player.getPreferredFoot() == Foot.BOTH;
    }

    private boolean matchesCompetition(PlayerStint stint, String normalizedCompFilter) {
        if (normalizedCompFilter == null) {
            return true;
        }
        String compName = stint.getSeason().getCompetition().getName();
        return compName != null && compName.toLowerCase(Locale.ROOT).contains(normalizedCompFilter);
    }

    private boolean isPreContractStint(PlayerStint stint) {
        Integer months = PlayerMetricsMapper.computeContractMonthsRemaining(stint.getContractUntil());
        return PlayerMetricsMapper.isPreContractEligible(stint.getAvailabilityStatus(), months);
    }
}
