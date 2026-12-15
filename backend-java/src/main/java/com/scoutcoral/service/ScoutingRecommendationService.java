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
            int limit
    ) {
        Club targetClub = clubRepository.findById(targetClubId)
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + targetClubId));

        int effectiveMaxSalary = maxSalaryTier != null ? maxSalaryTier : Math.min(5, targetClub.getBudgetTier() + 1);
        int effectiveMaxAge = maxAge != null ? maxAge : 29;
        double effectiveMinMinutes = minMinutesPct != null ? minMinutesPct : 20.0;
        if (effectiveMaxSalary < 1 || effectiveMaxSalary > 5) {
            throw new BusinessRuleException("maxSalaryTier deve estar entre 1 e 5.");
        }
        int effectiveLimit = Math.max(1, Math.min(50, limit));

        List<PlayerStint> marketStints = stintRepository.findMarketCandidatesExcludingClub(targetClubId);
        Map<String, PlayerSeasonSummary> summaryIndex =
                PlayerMetricsMapper.indexSummaries(summaryRepository.findAllCurrentSummaries());

        Map<Long, ShortlistStatus> shortlistByPlayer = shortlistRepository.findByClubId(targetClubId).stream()
                .collect(Collectors.toMap(
                        ss -> ss.getPlayer().getId(),
                        ScoutingShortlist::getStatus,
                        (a, b) -> a
                ));

        LocalDate today = LocalDate.now();

        List<PlayerStint> positionMatches = marketStints.stream()
                .filter(stint -> matchesPosition(stint.getPlayer(), position))
                .filter(stint -> matchesPreferredFoot(stint.getPlayer(), preferredFoot))
                .filter(stint -> availabilityFilter == null || stint.getAvailabilityStatus() == availabilityFilter)
                .toList();

        List<RecommendedPlayerDto> ranked = positionMatches.stream()
                .map(stint -> evaluateCandidate(
                        stint,
                        summaryIndex.get(PlayerMetricsMapper.summaryKey(
                                stint.getPlayer().getId(), stint.getClub().getId(), stint.getSeason().getId()
                        )),
                        position != null ? position : stint.getPlayer().getPrimaryPosition(),
                        effectiveMaxSalary,
                        effectiveMaxAge,
                        shortlistByPlayer.get(stint.getPlayer().getId()),
                        today
                ))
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
                effectiveMaxSalary,
                effectiveMaxAge,
                effectiveMinMinutes,
                positionMatches.size(),
                ranked
        );
    }

    public RecommendedPlayerDto evaluateCandidate(
            PlayerStint stint,
            PlayerSeasonSummary summary,
            Position targetPosition,
            int maxSalaryTier,
            int maxAge,
            ShortlistStatus shortlistStatus,
            LocalDate today
    ) {
        Player player = stint.getPlayer();
        int age = PlayerMetricsMapper.computeAge(player.getBirthDate(), today);
        double minutesPct = summary != null ? summary.getMinutesPct().doubleValue() : 0.0;
        double g90 = summary != null ? summary.getGoalsPer90().doubleValue() : 0.0;
        double a90 = summary != null ? summary.getAssistsPer90().doubleValue() : 0.0;
        double c90 = summary != null ? summary.getCardsPer90().doubleValue() : 0.0;
        double consistency = summary != null ? summary.getConsistencyScore().doubleValue() : 0.0;

        FitScoreCalculator.FitScoreResult scoreResult = fitScoreCalculator.calculate(
                new FitScoreCalculator.FitScoreInput(
                        targetPosition,
                        age,
                        maxAge,
                        minutesPct,
                        g90,
                        a90,
                        c90,
                        consistency,
                        stint.getAvailabilityStatus(),
                        stint.getSalaryTierEstimate(),
                        maxSalaryTier,
                        stint.getSeason().getCompetition().getTierLevel()
                )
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
                stint.getSeason().getCompetition().getTierLevel(),
                stint.getAvailabilityStatus(),
                stint.getContractUntil(),
                stint.getSalaryTierEstimate(),
                summary != null ? summary.getMatchesPlayed() : 0,
                summary != null ? summary.getTotalMinutes() : 0,
                minutesPct,
                summary != null ? summary.getGoals() : 0,
                summary != null ? summary.getAssists() : 0,
                g90,
                a90,
                c90,
                consistency,
                scoreResult.totalScore(),
                scoreResult.breakdown(),
                shortlistStatus
        );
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
}
