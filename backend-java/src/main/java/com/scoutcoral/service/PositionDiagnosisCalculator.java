package com.scoutcoral.service;

import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;
import com.scoutcoral.dto.CareerSeasonDto;
import com.scoutcoral.dto.ClubNeedDto;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.PositionDiagnosisResponse;
import com.scoutcoral.dto.PositionDiagnosisResponse.*;
import com.scoutcoral.dto.SquadPlayerDto;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * SPEC-024: Lean orchestrator for 5-dimension positional diagnosis across all 7 positions
 * ({@code GOL}, {@code ZAG}, {@code LAT}, {@code VOL}, {@code MEI}, {@code PON}, {@code ATA}).
 */
@Component
public class PositionDiagnosisCalculator {

    private final PlayerDiagnosisEvaluator playerEvaluator;
    private final SectorNarrativeBuilder narrativeBuilder;
    private final MarketRecommendationBuilder marketRecommendationBuilder;

    public PositionDiagnosisCalculator() {
        this(new PlayerDiagnosisEvaluator(), new SectorNarrativeBuilder(), new MarketRecommendationBuilder());
    }

    @org.springframework.beans.factory.annotation.Autowired
    public PositionDiagnosisCalculator(
            PlayerDiagnosisEvaluator playerEvaluator,
            SectorNarrativeBuilder narrativeBuilder,
            MarketRecommendationBuilder marketRecommendationBuilder
    ) {
        this.playerEvaluator = Objects.requireNonNull(playerEvaluator, "playerEvaluator must not be null");
        this.narrativeBuilder = Objects.requireNonNull(narrativeBuilder, "narrativeBuilder must not be null");
        this.marketRecommendationBuilder = Objects.requireNonNull(marketRecommendationBuilder, "marketRecommendationBuilder must not be null");
    }

    public PositionDiagnosisResponse calculate(
            ClubSummaryDto club,
            Position position,
            List<SquadPlayerDto> primaryPlayers,
            List<SquadPlayerDto> secondaryPlayers,
            ClubNeedDto existingNeed
    ) {
        return calculate(club, position, primaryPlayers, secondaryPlayers, existingNeed, Map.of());
    }

    public PositionDiagnosisResponse calculate(
            ClubSummaryDto club,
            Position position,
            List<SquadPlayerDto> primaryPlayers,
            List<SquadPlayerDto> secondaryPlayers,
            ClubNeedDto existingNeed,
            Map<Long, List<CareerSeasonDto>> careerHistoryByPlayer
    ) {
        Objects.requireNonNull(club, "club must not be null");
        Objects.requireNonNull(position, "position must not be null");

        PositionDiagnosisProfile profile = PositionDiagnosisProfile.forPosition(position);

        List<VersatilePlayerDto> versatileCover = playerEvaluator.evaluateVersatileCover(position, secondaryPlayers);
        Map<Long, List<CareerSeasonDto>> historyMap = careerHistoryByPlayer != null ? careerHistoryByPlayer : Map.of();
        List<DiagnosedPlayerDto> diagnosedPlayers = playerEvaluator.evaluatePlayers(profile, primaryPlayers).stream()
                .map(p -> p.withCareerHistory(historyMap.getOrDefault(p.playerId(), List.of())))
                .toList();

        QuantitativeCoverageDto quantitative = narrativeBuilder.buildQuantitativeCoverage(
                profile,
                diagnosedPlayers,
                versatileCover.size()
        );
        SportQualityDto sportQuality = narrativeBuilder.buildSportQuality(profile, diagnosedPlayers);
        DepthHierarchyDto depthHierarchy = narrativeBuilder.buildDepthHierarchy(profile, diagnosedPlayers);
        AvailabilityRiskDto availabilityRisk = narrativeBuilder.buildAvailabilityRisk(profile, diagnosedPlayers);
        DataReliabilityDto dataReliability = narrativeBuilder.buildDataReliability(profile, diagnosedPlayers);

        List<DiagnosisIssueDto> issues = narrativeBuilder.buildDiagnosisIssues(
                profile,
                quantitative,
                sportQuality,
                depthHierarchy,
                dataReliability,
                availabilityRisk
        );

        Priority overallSeverity = narrativeBuilder.computeOverallSeverity(issues, availabilityRisk);
        String headlineVerdict = narrativeBuilder.buildHeadlineVerdict(
                profile,
                diagnosedPlayers,
                issues,
                quantitative,
                depthHierarchy,
                availabilityRisk
        );

        SuggestedNeedPresetDto suggestedNeed = marketRecommendationBuilder.buildSuggestedNeed(
                profile,
                club,
                quantitative,
                depthHierarchy,
                availabilityRisk,
                issues
        );

        return new PositionDiagnosisResponse(
                club,
                position,
                position.getLabelPt(),
                overallSeverity,
                headlineVerdict,
                issues,
                quantitative,
                sportQuality,
                depthHierarchy,
                availabilityRisk,
                dataReliability,
                diagnosedPlayers,
                versatileCover,
                suggestedNeed,
                existingNeed
        );
    }
}
