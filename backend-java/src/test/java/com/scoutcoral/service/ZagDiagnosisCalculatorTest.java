package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.PositionDiagnosisResponse;
import com.scoutcoral.dto.PositionDiagnosisResponse.*;
import com.scoutcoral.dto.SquadPlayerDto;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ZagDiagnosisCalculatorTest {

    private final ZagDiagnosisCalculator calculator = new ZagDiagnosisCalculator();

    private static final ClubSummaryDto SANTA_CRUZ = new ClubSummaryDto(
            1L,
            "club-sta",
            "Santa Cruz FC",
            "STA",
            "PE",
            2
    );

    @Test
    void emptyPositionShouldFlagQuantitativeQualitativeAndDepthGapsWithHighSeverityAndMaxAge30() {
        PositionDiagnosisResponse res = calculator.calculate(SANTA_CRUZ, List.of(), List.of(), null);

        assertThat(res.position()).isEqualTo(Position.ZAG);
        assertThat(res.overallSeverity()).isEqualTo(Priority.HIGH);
        assertThat(res.players()).isEmpty();
        assertThat(res.quantitativeCoverage().totalPrimaryPlayers()).isZero();
        assertThat(res.quantitativeCoverage().hasGap()).isTrue();
        assertThat(res.sportQuality().hasGap()).isTrue();
        assertThat(res.depthHierarchy().hasGap()).isTrue();

        assertThat(res.issues())
                .extracting(DiagnosisIssueDto::code)
                .contains(
                        DiagnosisIssueCode.QUANTITATIVE_GAP,
                        DiagnosisIssueCode.DEPTH_GAP,
                        DiagnosisIssueCode.QUALITATIVE_GAP
                );

        assertThat(res.suggestedNeed().position()).isEqualTo(Position.ZAG);
        assertThat(res.suggestedNeed().priority()).isEqualTo(Priority.HIGH);
        assertThat(res.suggestedNeed().minMinutesPct()).isEqualTo(50.0);
        assertThat(res.suggestedNeed().maxAge()).isEqualTo(30);
        assertThat(res.suggestedNeed().maxSalaryTier()).isEqualTo(2);
    }

    @Test
    void insufficientHeadcountShouldTriggerQuantitativeGapWhenTotalBelowFourOrProsBelowThree() {
        // Case A: 2 solid starters, total = 2 (< 4) -> QUANTITATIVE_GAP
        SquadPlayerDto s1 = buildZag(1L, "Zagueiro A", 26, false, 1800, 65.0, 2000, 6.90, 63.0, 1.1, 1.1, 86.0,
                LocalDate.of(2027, 12, 31), 0, DataConfidence.OFFICIAL);
        SquadPlayerDto s2 = buildZag(2L, "Zagueiro B", 27, false, 1750, 62.0, 1900, 6.85, 61.0, 1.0, 1.1, 85.0,
                LocalDate.of(2027, 12, 31), 0, DataConfidence.OFFICIAL);

        PositionDiagnosisResponse twoOnly = calculator.calculate(SANTA_CRUZ, List.of(s1, s2), List.of(), null);
        assertThat(twoOnly.quantitativeCoverage().hasGap()).isTrue();
        assertThat(twoOnly.issues()).extracting(DiagnosisIssueDto::code)
                .contains(DiagnosisIssueCode.QUANTITATIVE_GAP);

        // Case B: 2 Pros + 2 Youth = 4 total, but professionalCount = 2 (< 3) -> QUANTITATIVE_GAP
        SquadPlayerDto y1 = buildYouthZag(3L, "Base 1");
        SquadPlayerDto y2 = buildYouthZag(4L, "Base 2");
        PositionDiagnosisResponse twoProsTwoYouth = calculator.calculate(
                SANTA_CRUZ, List.of(s1, s2, y1, y2), List.of(), null
        );
        assertThat(twoProsTwoYouth.quantitativeCoverage().totalPrimaryPlayers()).isEqualTo(4);
        assertThat(twoProsTwoYouth.quantitativeCoverage().professionalCount()).isEqualTo(2);
        assertThat(twoProsTwoYouth.quantitativeCoverage().youthCount()).isEqualTo(2);
        assertThat(twoProsTwoYouth.quantitativeCoverage().hasGap()).isTrue();
        assertThat(twoProsTwoYouth.issues()).extracting(DiagnosisIssueDto::code)
                .contains(DiagnosisIssueCode.QUANTITATIVE_GAP);
    }

    @Test
    void santaCruzRealProfileShouldPassQuantitativeCoverageAndDetectDepthQualitativeAndInsufficientDataMultiProblem() {
        // Real Santa Cruz profile: 3 Pros + 1 Base = 4 total -> NO quantitative gap (Decision 1),
        // but triggers DEPTH_GAP, QUALITATIVE_GAP, INSUFFICIENT_DATA, and maxAge = 30 (Decision 2).
        SquadPlayerDto ricardoSilva = buildZag(
                10L, "Ricardo Silva", 34, false,
                1828, 61.55, 3662,
                6.92, 67.72, 0.84, 1.03, 89.0,
                null, 0, DataConfidence.NEWS_RUMOR
        );
        SquadPlayerDto ricardoGraca = buildZag(
                11L, "Ricardo Graça", 29, false,
                747, 21.84, 837,
                null, null, null, null, null,
                null, 0, DataConfidence.NEWS_RUMOR
        );
        SquadPlayerDto williamAlves = buildZag(
                12L, "William Alves", 39, false,
                90, 11.11, 180,
                7.00, 55.56, 0.0, 1.00, null,
                null, 0, DataConfidence.NEWS_RUMOR
        );
        SquadPlayerDto lucianoBico = buildYouthZag(13L, "Luciano Bico");

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ,
                List.of(ricardoSilva, ricardoGraca, williamAlves, lucianoBico),
                List.of(),
                null
        );

        // Decision 1: 3 Pro + 1 Youth satisfies 4/4 quantitative coverage
        assertThat(res.quantitativeCoverage().totalPrimaryPlayers()).isEqualTo(4);
        assertThat(res.quantitativeCoverage().professionalCount()).isEqualTo(3);
        assertThat(res.quantitativeCoverage().youthCount()).isEqualTo(1);
        assertThat(res.quantitativeCoverage().hasGap()).isFalse();

        // Multi-problem detection without QUANTITATIVE_GAP
        assertThat(res.issues())
                .extracting(DiagnosisIssueDto::code)
                .containsExactlyInAnyOrder(
                        DiagnosisIssueCode.DEPTH_GAP,
                        DiagnosisIssueCode.QUALITATIVE_GAP,
                        DiagnosisIssueCode.INSUFFICIENT_DATA
                );

        // Hierarchy roles
        assertThat(res.players()).hasSize(4);
        DiagnosedPlayerDto dSilva = findByName(res, "Ricardo Silva");
        DiagnosedPlayerDto dGraca = findByName(res, "Ricardo Graça");
        DiagnosedPlayerDto dWilliam = findByName(res, "William Alves");
        DiagnosedPlayerDto dBico = findByName(res, "Luciano Bico");

        assertThat(dSilva.hierarchyRole()).isEqualTo(HierarchyRole.STARTER);
        assertThat(dSilva.ageLoadMonitor()).isTrue();
        assertThat(dSilva.contractDisplayLabel()).isEqualTo("Contrato não informado");

        assertThat(dGraca.hierarchyRole()).isEqualTo(HierarchyRole.ROTATION);
        assertThat(dGraca.avgRating()).isNull();
        assertThat(dGraca.duelsWonPct()).isNull();
        assertThat(dGraca.defActionsPer90()).isNull();
        assertThat(dGraca.passAccuracy()).isNull();
        assertThat(dGraca.hasValidTechnicalSample()).isFalse();

        // William Alves has 90 min (< 450 min): metrics kept non-null where available, but tier = INSUFFICIENT_SAMPLE
        assertThat(dWilliam.hierarchyRole()).isEqualTo(HierarchyRole.RESERVE_OR_YOUTH);
        assertThat(dWilliam.hasValidTechnicalSample()).isFalse();
        assertThat(dWilliam.avgRating()).isEqualTo(7.0);
        assertThat(dWilliam.avgRatingTier()).isEqualTo(MetricTier.INSUFFICIENT_SAMPLE);
        assertThat(dWilliam.passAccuracy()).isNull();
        assertThat(dWilliam.passAccuracyTier()).isEqualTo(MetricTier.UNAVAILABLE);
        assertThat(dWilliam.ageLoadMonitor()).isTrue();

        assertThat(dBico.hierarchyRole()).isEqualTo(HierarchyRole.RESERVE_OR_YOUTH);
        assertThat(dBico.totalMinutes()).isNull();
        assertThat(dBico.avgRating()).isNull();

        // Decision 2: Average age is (34+29+39)/3 = 34.0 >= 30.0 -> maxAge MUST be 30 (never 28)
        assertThat(res.availabilityRisk().averageAge()).isEqualTo(34.0);
        assertThat(res.suggestedNeed().maxAge()).isEqualTo(30);
        assertThat(res.suggestedNeed().priority()).isEqualTo(Priority.HIGH);
        assertThat(res.suggestedNeed().minMinutesPct()).isEqualTo(50.0);
    }

    @Test
    void newsRumorAloneMustNeverTriggerInsufficientDataWhenTechnicalMetricsAndContractsArePresent() {
        LocalDate contract2027 = LocalDate.of(2027, 11, 30);
        SquadPlayerDto p1 = buildZag(1L, "Zagueiro 1", 26, false, 1800, 65.0, 2200, 6.95, 64.0, 1.1, 1.2, 87.0,
                contract2027, 0, DataConfidence.NEWS_RUMOR);
        SquadPlayerDto p2 = buildZag(2L, "Zagueiro 2", 28, false, 1650, 60.0, 2000, 6.85, 61.0, 1.0, 1.1, 85.5,
                contract2027, 0, DataConfidence.NEWS_RUMOR);
        SquadPlayerDto p3 = buildZag(3L, "Zagueiro 3", 25, false, 800, 35.0, 1100, 6.72, 58.0, 0.9, 0.9, 82.0,
                contract2027, 0, DataConfidence.NEWS_RUMOR);
        SquadPlayerDto p4 = buildZag(4L, "Zagueiro 4", 21, true, 500, 22.0, 0, 6.60, 55.0, 0.8, 0.8, 80.0,
                contract2027, 0, DataConfidence.NEWS_RUMOR);

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ, List.of(p1, p2, p3, p4), List.of(), null
        );

        assertThat(res.dataReliability().newsRumorRosterSourceCount()).isEqualTo(4);
        assertThat(res.dataReliability().hasInsufficientDataAlert()).isFalse();
        assertThat(res.issues()).isEmpty();
        assertThat(res.overallSeverity()).isEqualTo(Priority.LOW);
    }

    @Test
    void starterCandidatePrevSeasonDmAlertsAgeMonitorAndVersatileCoverShouldBeClassifiedWithoutInflatingHeadcount() {
        LocalDate contract2027 = LocalDate.of(2027, 12, 31);

        // Short 2026 sample (200 min) + 2100 min in 2025 -> STARTER_CANDIDATE_PREV_SEASON
        SquadPlayerDto prevSeasonCandidate = buildZag(
                20L, "Zagueiro Lastro 2025", 34, false,
                200, 20.0, 2100,
                6.75, 60.0, 1.0, 1.0, 84.0,
                contract2027, 3, DataConfidence.OFFICIAL
        );
        SquadPlayerDto starter = buildZag(
                21L, "Titular Absoluto", 27, false,
                1900, 70.0, 2500,
                7.05, 65.0, 1.2, 1.3, 88.0,
                contract2027, 0, DataConfidence.OFFICIAL
        );
        SquadPlayerDto zeroMinPro = buildZagWithoutStats(22L, "Profissional Zero Min", 24, contract2027);

        // Versatile LAT who has secondaryPosition = ZAG
        SquadPlayerDto versatileLat = new SquadPlayerDto(
                99L, "Lateral Polivalente", 26, Position.LAT, Position.ZAG, Foot.LEFT, 181, 6,
                contract2027, 10, false, AvailabilityStatus.ACTIVE, null, "Série B",
                true, 18, 16, 1450, 55.0, 1, 2, 0.06, 0.12, 0.18, 70.0,
                6.80, 0.2, 0.9, 82.0, 1.4, 1.1, 57.0, 0.6, null,
                2025, 25, 2000, DataConfidence.OFFICIAL, "API-Football v3", null,
                false, 0, null, null, null
        );

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ,
                List.of(prevSeasonCandidate, starter, zeroMinPro),
                List.of(versatileLat),
                null
        );

        // Versatile player is listed in auxiliary cover but NEVER added to totalPrimaryPlayers (remains 3, < 4)
        assertThat(res.quantitativeCoverage().totalPrimaryPlayers()).isEqualTo(3);
        assertThat(res.quantitativeCoverage().versatileCoverCount()).isEqualTo(1);
        assertThat(res.quantitativeCoverage().hasGap()).isTrue();
        assertThat(res.versatileCoverPlayers()).hasSize(1);
        assertThat(res.versatileCoverPlayers().get(0).name()).isEqualTo("Lateral Polivalente");

        DiagnosedPlayerDto dPrev = findByName(res, "Zagueiro Lastro 2025");
        assertThat(dPrev.hierarchyRole()).isEqualTo(HierarchyRole.STARTER_CANDIDATE_PREV_SEASON);
        assertThat(dPrev.medicalAlert()).isTrue();
        assertThat(dPrev.ageLoadMonitor()).isTrue();

        assertThat(res.availabilityRisk().medicalAlertCount()).isEqualTo(1);
        assertThat(res.availabilityRisk().ageMonitorCount()).isEqualTo(1);

        // Zero-minute player keeps nulls (never coerced to 0)
        DiagnosedPlayerDto dZero = findByName(res, "Profissional Zero Min");
        assertThat(dZero.totalMinutes()).isNull();
        assertThat(dZero.avgRating()).isNull();
        assertThat(dZero.duelsWonPct()).isNull();
        assertThat(dZero.defActionsPer90()).isNull();
        assertThat(dZero.passAccuracy()).isNull();
    }

    @Test
    void contractNullAcrossAllActivePlayersShouldTriggerInsufficientDataEvenWithCompleteTechnicalSamples() {
        SquadPlayerDto p1 = buildZag(1L, "Z1", 25, false, 1600, 60.0, 1800, 6.9, 62.0, 1.1, 1.0, 86.0,
                null, 0, DataConfidence.OFFICIAL);
        SquadPlayerDto p2 = buildZag(2L, "Z2", 26, false, 1550, 58.0, 1700, 6.85, 61.0, 1.0, 1.1, 85.0,
                null, 0, DataConfidence.OFFICIAL);
        SquadPlayerDto p3 = buildZag(3L, "Z3", 24, false, 900, 38.0, 1200, 6.75, 58.0, 0.9, 0.9, 83.0,
                null, 0, DataConfidence.OFFICIAL);
        SquadPlayerDto p4 = buildZag(4L, "Z4", 22, false, 600, 26.0, 900, 6.65, 56.0, 0.8, 0.9, 81.0,
                null, 0, DataConfidence.OFFICIAL);

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ, List.of(p1, p2, p3, p4), List.of(), null
        );

        assertThat(res.dataReliability().validTechnicalSampleCount()).isEqualTo(4);
        assertThat(res.dataReliability().allContractsUnknown()).isTrue();
        assertThat(res.dataReliability().hasInsufficientDataAlert()).isTrue();
        assertThat(res.issues())
                .extracting(DiagnosisIssueDto::code)
                .containsExactly(DiagnosisIssueCode.INSUFFICIENT_DATA);
    }

    @Test
    void sufficientQuantityAndMinutesWithPoorTechnicalNumbersShouldFlagQualitativeGap() {
        LocalDate contract2027 = LocalDate.of(2027, 12, 31);
        // 4 pros with >= 950 min, but poor ratings (< 6.4) and weak duels/defActions/passAccuracy
        SquadPlayerDto p1 = buildZag(1L, "Fraco 1", 27, false, 1400, 55.0, 1500, 6.30, 44.0, 0.5, 0.6, 72.0,
                contract2027, 0, DataConfidence.OFFICIAL);
        SquadPlayerDto p2 = buildZag(2L, "Fraco 2", 28, false, 1350, 52.0, 1400, 6.35, 46.0, 0.6, 0.5, 74.0,
                contract2027, 0, DataConfidence.OFFICIAL);
        SquadPlayerDto p3 = buildZag(3L, "Fraco 3", 25, false, 950, 40.0, 1000, 6.25, 43.0, 0.4, 0.5, 71.0,
                contract2027, 0, DataConfidence.OFFICIAL);
        SquadPlayerDto p4 = buildZag(4L, "Fraco 4", 23, false, 600, 25.0, 800, 6.40, 47.0, 0.6, 0.6, 75.0,
                contract2027, 0, DataConfidence.OFFICIAL);

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ, List.of(p1, p2, p3, p4), List.of(), null
        );

        assertThat(res.quantitativeCoverage().hasGap()).isFalse();
        assertThat(res.sportQuality().hasGap()).isTrue();
        assertThat(res.sportQuality().solidOrRegularStarterLevelCount()).isZero();
        assertThat(res.issues())
                .extracting(DiagnosisIssueDto::code)
                .contains(DiagnosisIssueCode.QUALITATIVE_GAP, DiagnosisIssueCode.DEPTH_GAP);
    }

    private static DiagnosedPlayerDto findByName(PositionDiagnosisResponse res, String name) {
        return res.players().stream()
                .filter(p -> p.name().equals(name))
                .findFirst()
                .orElseThrow();
    }

    private static SquadPlayerDto buildZag(
            Long id,
            String name,
            Integer age,
            boolean youthPromoted,
            Integer totalMinutes2026,
            Double minutesPct2026,
            Integer prevSeasonMinutes2025,
            Double avgRating,
            Double duelsWonPct,
            Double tacklesPer90,
            Double interceptionsPer90,
            Double passAccuracy,
            LocalDate contractUntil,
            int injuryCountRecent,
            DataConfidence confidence
    ) {
        Integer monthsRemaining = contractUntil != null ? 10 : null;
        return new SquadPlayerDto(
                id,
                name,
                age,
                Position.ZAG,
                null,
                Foot.RIGHT,
                187,
                4,
                contractUntil,
                monthsRemaining,
                false,
                AvailabilityStatus.ACTIVE,
                null,
                "Brasileirão Série B",
                true,
                totalMinutes2026 != null ? Math.max(1, totalMinutes2026 / 90) : null,
                totalMinutes2026 != null ? Math.max(1, totalMinutes2026 / 90) : null,
                totalMinutes2026,
                minutesPct2026,
                0,
                0,
                0.0,
                0.0,
                0.10,
                70.0,
                avgRating,
                0.05,
                0.15,
                passAccuracy,
                tacklesPer90,
                interceptionsPer90,
                duelsWonPct,
                0.05,
                null,
                2025,
                prevSeasonMinutes2025 != null && prevSeasonMinutes2025 > 0 ? Math.max(1, prevSeasonMinutes2025 / 90) : 0,
                prevSeasonMinutes2025,
                confidence,
                confidence == DataConfidence.OFFICIAL ? "API-Football v3" : "Imprensa esportiva",
                null,
                youthPromoted,
                injuryCountRecent,
                injuryCountRecent > 0 ? LocalDate.of(2026, 10, 10) : null,
                injuryCountRecent > 0 ? "Lesão muscular" : null,
                null
        );
    }

    private static SquadPlayerDto buildZagWithoutStats(Long id, String name, Integer age, LocalDate contractUntil) {
        return new SquadPlayerDto(
                id,
                name,
                age,
                Position.ZAG,
                null,
                Foot.RIGHT,
                186,
                14,
                contractUntil,
                contractUntil != null ? 10 : null,
                false,
                AvailabilityStatus.ACTIVE,
                null,
                "Brasileirão Série B",
                false,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                DataConfidence.OFFICIAL,
                "API-Football v3",
                null,
                false,
                0,
                null,
                null,
                null
        );
    }

    private static SquadPlayerDto buildYouthZag(Long id, String name) {
        return new SquadPlayerDto(
                id,
                name,
                null,
                Position.ZAG,
                null,
                null,
                null,
                null,
                null,
                null,
                false,
                AvailabilityStatus.ACTIVE,
                null,
                "Pernambucano",
                false,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                DataConfidence.NEWS_RUMOR,
                "BID Dez/2026",
                "Promovido da Base Sub-20",
                true,
                0,
                null,
                null,
                null
        );
    }
}
