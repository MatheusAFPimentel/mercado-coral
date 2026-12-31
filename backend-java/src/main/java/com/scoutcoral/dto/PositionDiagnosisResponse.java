package com.scoutcoral.dto;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;

import java.time.LocalDate;
import java.util.List;

/**
 * SPEC-023 / SPEC-024: Structured 5-dimension positional diagnosis contract for all 7 positions
 * ({@code GOL}, {@code ZAG}, {@code LAT}, {@code VOL}, {@code MEI}, {@code PON}, {@code ATA}).
 */
public record PositionDiagnosisResponse(
        ClubSummaryDto club,
        Position position,
        String positionLabel,
        Priority overallSeverity,
        String headlineVerdict,
        List<DiagnosisIssueDto> issues,
        QuantitativeCoverageDto quantitativeCoverage,
        SportQualityDto sportQuality,
        DepthHierarchyDto depthHierarchy,
        AvailabilityRiskDto availabilityRisk,
        DataReliabilityDto dataReliability,
        List<DiagnosedPlayerDto> players,
        List<VersatilePlayerDto> versatileCoverPlayers,
        SuggestedNeedPresetDto suggestedNeed,
        ClubNeedDto existingNeed
) {

    public enum DiagnosisIssueCode {
        QUANTITATIVE_GAP,
        QUALITATIVE_GAP,
        DEPTH_GAP,
        INSUFFICIENT_DATA
    }

    public enum MetricTier {
        SOLID,
        REGULAR,
        BELOW,
        INSUFFICIENT_SAMPLE,
        UNAVAILABLE
    }

    public enum HierarchyRole {
        STARTER,
        STARTER_CANDIDATE_PREV_SEASON,
        ROTATION,
        RESERVE_OR_YOUTH
    }

    public record DiagnosisIssueDto(
            DiagnosisIssueCode code,
            String label,
            Priority severity,
            String detail
    ) {}

    public record DiagnosisMetricDto(
            String key,
            String label,
            Double value,
            int decimals,
            String suffix,
            MetricTier tier
    ) {}

    public record QuantitativeCoverageDto(
            int idealCount,
            int totalPrimaryPlayers,
            int professionalCount,
            int youthCount,
            int versatileCoverCount,
            boolean hasGap,
            String summary
    ) {}

    public record SportQualityDto(
            int minimumMinutesThreshold,
            int evaluablePlayersCount,
            int solidOrRegularStarterLevelCount,
            Double weightedAvgRating,
            List<DiagnosisMetricDto> metrics,
            boolean hasGap,
            String summary
    ) {}

    public record DepthHierarchyDto(
            int requiredStarters,
            int requiredReadyDepth,
            int starterCount,
            int starterCandidatePrevSeasonCount,
            int rotationCount,
            int reserveOrYouthCount,
            boolean hasGap,
            String summary
    ) {}

    public record AvailabilityRiskDto(
            Double averageAge,
            int unknownContractCount,
            int expiringContractCount,
            int medicalAlertCount,
            int ageMonitorCount,
            List<String> alerts,
            String summary
    ) {}

    public record DataReliabilityDto(
            int currentSeasonYear,
            int prevSeasonYear,
            int totalPlayers,
            int officialStatsCount,
            int validTechnicalSampleCount,
            int officialRosterSourceCount,
            int newsRumorRosterSourceCount,
            boolean allContractsUnknown,
            boolean hasInsufficientDataAlert,
            List<String> missingDataItems,
            String summary
    ) {}

    public record DiagnosedPlayerDto(
            Long playerId,
            String name,
            String photoUrl,
            Integer shirtNumber,
            Integer age,
            Foot preferredFoot,
            Integer heightCm,
            Position secondaryPosition,
            boolean youthPromoted,
            HierarchyRole hierarchyRole,
            String hierarchyLabel,
            String hierarchyReason,
            String competitionName,
            Integer seasonYear,
            Integer statsSeasonYear,
            String statsCompetitionName,
            boolean hasOfficialStats,
            boolean hasValidTechnicalSample,
            Integer matchesPlayed,
            Integer matchesStarted,
            Integer totalMinutes,
            Double minutesPct,
            Integer prevSeasonYear,
            Integer prevSeasonMatches,
            Integer prevSeasonMinutes,
            Double avgRating,
            List<DiagnosisMetricDto> metrics,
            AvailabilityStatus availabilityStatus,
            LocalDate contractUntil,
            Integer contractMonthsRemaining,
            String contractDisplayLabel,
            int injuryCountRecent,
            LocalDate lastInjuryDate,
            String lastInjuryReason,
            boolean medicalAlert,
            boolean ageLoadMonitor,
            DataConfidence dataConfidence,
            String dataSource,
            String sourceNote,
            List<CareerSeasonDto> careerHistory
    ) {
        public DiagnosedPlayerDto withCareerHistory(List<CareerSeasonDto> history) {
            return new DiagnosedPlayerDto(
                    playerId, name, photoUrl, shirtNumber, age, preferredFoot, heightCm,
                    secondaryPosition, youthPromoted, hierarchyRole, hierarchyLabel, hierarchyReason,
                    competitionName, seasonYear, statsSeasonYear, statsCompetitionName, hasOfficialStats, hasValidTechnicalSample,
                    matchesPlayed, matchesStarted, totalMinutes, minutesPct,
                    prevSeasonYear, prevSeasonMatches, prevSeasonMinutes, avgRating, metrics,
                    availabilityStatus, contractUntil, contractMonthsRemaining, contractDisplayLabel,
                    injuryCountRecent, lastInjuryDate, lastInjuryReason, medicalAlert, ageLoadMonitor,
                    dataConfidence, dataSource, sourceNote,
                    history != null ? history : List.of()
            );
        }
    }

    public record VersatilePlayerDto(
            Long playerId,
            String name,
            Position primaryPosition,
            Integer age,
            Foot preferredFoot,
            Integer totalMinutes,
            Double minutesPct
    ) {}

    public record SuggestedNeedPresetDto(
            Position position,
            Priority priority,
            double minMinutesPct,
            int maxAge,
            int maxSalaryTier,
            String notes
    ) {}
}
