package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;
import com.scoutcoral.dto.CareerSeasonDto;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.PositionDiagnosisResponse;
import com.scoutcoral.dto.PositionDiagnosisResponse.*;
import com.scoutcoral.dto.SquadPlayerDto;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class PositionDiagnosisCalculatorTest {

    private final PositionDiagnosisCalculator calculator = new PositionDiagnosisCalculator();

    private static final ClubSummaryDto SANTA_CRUZ = new ClubSummaryDto(
            1L,
            "club-sta",
            "Santa Cruz FC",
            "STA",
            "PE",
            2
    );

    @Test
    void allSevenPositionProfilesShouldMatchSpec024TargetsAndFourKpiKeys() {
        Map<Position, List<String>> expectedKeys = Map.of(
                Position.GOL, List.of("avgRating", "savesPer90", "goalsConcededPer90", "passAccuracy"),
                Position.ZAG, List.of("avgRating", "duelsWonPct", "defActionsPer90", "passAccuracy"),
                Position.LAT, List.of("avgRating", "defActionsPer90", "keyPassesPer90", "duelsWonPct"),
                Position.VOL, List.of("avgRating", "duelsWonPct", "defActionsPer90", "passAccuracy"),
                Position.MEI, List.of("avgRating", "keyPassesPer90", "passAccuracy", "goalInvolvementsPer90"),
                Position.PON, List.of("avgRating", "dribblesPer90", "keyPassesPer90", "shotsOnTargetPer90"),
                Position.ATA, List.of("avgRating", "goalsPer90", "shotsOnTargetPer90", "duelsWonPct")
        );

        assertProfile(Position.GOL, 3, 2, 1, 2, expectedKeys.get(Position.GOL));
        assertProfile(Position.ZAG, 4, 3, 2, 3, expectedKeys.get(Position.ZAG));
        assertProfile(Position.LAT, 4, 3, 2, 2, expectedKeys.get(Position.LAT));
        assertProfile(Position.VOL, 4, 3, 1, 3, expectedKeys.get(Position.VOL));
        assertProfile(Position.MEI, 3, 2, 1, 2, expectedKeys.get(Position.MEI));
        assertProfile(Position.PON, 4, 3, 2, 2, expectedKeys.get(Position.PON));
        assertProfile(Position.ATA, 3, 3, 1, 3, expectedKeys.get(Position.ATA));
    }

    private static void assertProfile(
            Position pos,
            int idealCount,
            int minProCount,
            int requiredStarters,
            int minStarterPlusRotationPro,
            List<String> expectedMetricKeys
    ) {
        PositionDiagnosisProfile p = PositionDiagnosisProfile.forPosition(pos);
        assertThat(p.idealCount()).isEqualTo(idealCount);
        assertThat(p.minProCount()).isEqualTo(minProCount);
        assertThat(p.requiredStarters()).isEqualTo(requiredStarters);
        assertThat(p.minStarterPlusRotationPro()).isEqualTo(minStarterPlusRotationPro);
        assertThat(p.metrics())
                .hasSize(4)
                .extracting(PositionDiagnosisProfile.MetricSpec::key)
                .containsExactlyElementsOf(expectedMetricKeys);
    }

    @ParameterizedTest
    @EnumSource(Position.class)
    void emptyPositionShouldFlagQuantitativeQualitativeAndDepthGapsWithHighSeverityAndMaxAge30ForAll7Positions(
            Position position
    ) {
        PositionDiagnosisResponse res = calculator.calculate(SANTA_CRUZ, position, List.of(), List.of(), null);

        assertThat(res.position()).isEqualTo(position);
        assertThat(res.positionLabel()).isEqualTo(position.getLabelPt());
        assertThat(res.overallSeverity()).isEqualTo(Priority.HIGH);
        assertThat(res.players()).isEmpty();
        assertThat(res.quantitativeCoverage().totalPrimaryPlayers()).isZero();
        assertThat(res.quantitativeCoverage().hasGap()).isTrue();
        assertThat(res.sportQuality().hasGap()).isTrue();
        assertThat(res.sportQuality().metrics()).hasSize(4);
        assertThat(res.depthHierarchy().hasGap()).isTrue();

        assertThat(res.issues())
                .extracting(DiagnosisIssueDto::code)
                .contains(
                        DiagnosisIssueCode.QUANTITATIVE_GAP,
                        DiagnosisIssueCode.DEPTH_GAP,
                        DiagnosisIssueCode.QUALITATIVE_GAP
                );

        assertThat(res.suggestedNeed().position()).isEqualTo(position);
        assertThat(res.suggestedNeed().priority()).isEqualTo(Priority.HIGH);
        assertThat(res.suggestedNeed().minMinutesPct()).isEqualTo(50.0);
        assertThat(res.suggestedNeed().maxAge()).isEqualTo(30);
        assertThat(res.suggestedNeed().maxSalaryTier()).isEqualTo(2);
    }

    @Test
    void santaCruzRealZagProfileShouldPassQuantitativeCoverageAndDetectDepthQualitativeAndInsufficientData() {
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
        SquadPlayerDto lucianoBico = buildYouth(13L, "Luciano Bico", Position.ZAG);

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ,
                Position.ZAG,
                List.of(ricardoSilva, ricardoGraca, williamAlves, lucianoBico),
                List.of(),
                null
        );

        assertThat(res.quantitativeCoverage().totalPrimaryPlayers()).isEqualTo(4);
        assertThat(res.quantitativeCoverage().professionalCount()).isEqualTo(3);
        assertThat(res.quantitativeCoverage().youthCount()).isEqualTo(1);
        assertThat(res.quantitativeCoverage().hasGap()).isFalse();

        assertThat(res.issues())
                .extracting(DiagnosisIssueDto::code)
                .containsExactlyInAnyOrder(
                        DiagnosisIssueCode.DEPTH_GAP,
                        DiagnosisIssueCode.QUALITATIVE_GAP,
                        DiagnosisIssueCode.INSUFFICIENT_DATA
                );

        DiagnosedPlayerDto dSilva = findByName(res, "Ricardo Silva");
        DiagnosedPlayerDto dGraca = findByName(res, "Ricardo Graça");
        DiagnosedPlayerDto dWilliam = findByName(res, "William Alves");
        DiagnosedPlayerDto dBico = findByName(res, "Luciano Bico");

        assertThat(dSilva.hierarchyRole()).isEqualTo(HierarchyRole.STARTER);
        assertThat(dSilva.competitionName()).isEqualTo("Brasileirão Série B");
        assertThat(dSilva.seasonYear()).isEqualTo(2027);
        assertThat(metricByKey(dSilva, "avgRating").value()).isEqualTo(6.92);
        assertThat(metricByKey(dSilva, "avgRating").tier()).isEqualTo(MetricTier.SOLID);
        assertThat(metricByKey(dSilva, "defActionsPer90").value()).isEqualTo(1.87);
        assertThat(metricByKey(dSilva, "defActionsPer90").tier()).isEqualTo(MetricTier.REGULAR);

        assertThat(dGraca.hierarchyRole()).isEqualTo(HierarchyRole.ROTATION);
        assertThat(dGraca.hasValidTechnicalSample()).isFalse();
        assertThat(dGraca.metrics()).allSatisfy(m -> {
            assertThat(m.value()).isNull();
            assertThat(m.tier()).isEqualTo(MetricTier.UNAVAILABLE);
        });

        assertThat(dWilliam.hierarchyRole()).isEqualTo(HierarchyRole.RESERVE_OR_YOUTH);
        assertThat(dWilliam.hasValidTechnicalSample()).isFalse();
        assertThat(metricByKey(dWilliam, "avgRating").value()).isEqualTo(7.00);
        assertThat(metricByKey(dWilliam, "avgRating").tier()).isEqualTo(MetricTier.INSUFFICIENT_SAMPLE);
        assertThat(metricByKey(dWilliam, "passAccuracy").value()).isNull();
        assertThat(metricByKey(dWilliam, "passAccuracy").tier()).isEqualTo(MetricTier.UNAVAILABLE);

        assertThat(dBico.hierarchyRole()).isEqualTo(HierarchyRole.RESERVE_OR_YOUTH);
        assertThat(dBico.totalMinutes()).isNull();
        assertThat(dBico.metrics()).allSatisfy(m -> assertThat(m.value()).isNull());

        assertThat(res.availabilityRisk().averageAge()).isEqualTo(34.0);
        assertThat(res.suggestedNeed().maxAge()).isEqualTo(30);
    }

    @Test
    void strictHasOfficialStatsGuardMustNeverCoerceGoalsAssistsOrGoalInvolvementsToZeroWhenStatsAreAbsent() {
        // Simulates a player with hasOfficialStats = false even if goalsPer90 / assistsPer90 were passed as 0.0
        SquadPlayerDto ataWithoutStats = new SquadPlayerDto(
                50L, "Atacante Sem Stats", 23, Position.ATA, null, Foot.RIGHT, 182, 9,
                null, null, false, AvailabilityStatus.ACTIVE, null,
                "Brasileirão Série B", 2027,
                false, // hasOfficialStats == false
                0, 0, 0, 0.0, 0, 0,
                0.0, 0.0, // goalsPer90 = 0.0, assistsPer90 = 0.0 must NEVER leak as 0.00!
                0.0, 0.0, null, null, null, null, null, null, null, null, null, null,
                null, null, null, DataConfidence.NEWS_RUMOR, "Imprensa", null,
                false, 0, null, null, null
        );

        SquadPlayerDto meiWithoutStats = new SquadPlayerDto(
                51L, "Meia Sem Stats", 21, Position.MEI, null, Foot.LEFT, 176, 10,
                null, null, false, AvailabilityStatus.ACTIVE, null,
                "Brasileirão Série B", 2027,
                false, // hasOfficialStats == false
                0, 0, 0, 0.0, 0, 0,
                0.0, 0.0, // goalsPer90 = 0.0, assistsPer90 = 0.0 must NEVER produce goalInvolvementsPer90 = 0.00!
                0.0, 0.0, null, null, null, null, null, null, null, null, null, null,
                null, null, null, DataConfidence.NEWS_RUMOR, "BID Dez/2026", null,
                true, 0, null, null, null
        );

        PositionDiagnosisResponse ataRes = calculator.calculate(
                SANTA_CRUZ, Position.ATA, List.of(ataWithoutStats), List.of(), null
        );
        DiagnosedPlayerDto diagnosedAta = ataRes.players().get(0);
        assertThat(diagnosedAta.hasOfficialStats()).isFalse();
        assertThat(diagnosedAta.totalMinutes()).isNull();
        assertThat(metricByKey(diagnosedAta, "goalsPer90").value()).isNull();
        assertThat(metricByKey(diagnosedAta, "goalsPer90").tier()).isEqualTo(MetricTier.UNAVAILABLE);

        PositionDiagnosisResponse meiRes = calculator.calculate(
                SANTA_CRUZ, Position.MEI, List.of(meiWithoutStats), List.of(), null
        );
        DiagnosedPlayerDto diagnosedMei = meiRes.players().get(0);
        assertThat(diagnosedMei.hasOfficialStats()).isFalse();
        assertThat(metricByKey(diagnosedMei, "goalInvolvementsPer90").value()).isNull();
        assertThat(metricByKey(diagnosedMei, "goalInvolvementsPer90").tier()).isEqualTo(MetricTier.UNAVAILABLE);
    }

    @Test
    void compositeMetricsMustStayNullUnlessHasOfficialStatsAndBothComponentTermsAreNonNull() {
        // LAT with tacklesPer90 = 1.60 but interceptionsPer90 = null -> defActionsPer90 MUST remain null
        SquadPlayerDto partialLat = new SquadPlayerDto(
                60L, "Lateral Parcial", 26, Position.LAT, null, Foot.RIGHT, 178, 2,
                LocalDate.of(2027, 12, 31), 10, false, AvailabilityStatus.ACTIVE, null,
                "Brasileirão Série B", 2027,
                true, 15, 14, 1200, 55.0, 0, 1, 0.0, 0.08, 0.15, 65.0,
                6.88, 0.2, 1.15, 80.0,
                1.60, null, // tackles present, interceptions null
                56.0, 0.8, null, null,
                2025, 20, 1600, DataConfidence.OFFICIAL, "API-Football v3", null,
                false, 0, null, null, null
        );

        PositionDiagnosisResponse latRes = calculator.calculate(
                SANTA_CRUZ, Position.LAT, List.of(partialLat), List.of(), null
        );
        DiagnosedPlayerDto dLat = latRes.players().get(0);
        assertThat(metricByKey(dLat, "defActionsPer90").value()).isNull();
        assertThat(metricByKey(dLat, "defActionsPer90").tier()).isEqualTo(MetricTier.UNAVAILABLE);
        assertThat(metricByKey(dLat, "keyPassesPer90").value()).isEqualTo(1.15);
        assertThat(metricByKey(dLat, "keyPassesPer90").tier()).isEqualTo(MetricTier.SOLID);

        // MEI with goalsPer90 = 0.25 and assistsPer90 = null -> goalInvolvementsPer90 MUST remain null
        SquadPlayerDto partialMei = new SquadPlayerDto(
                61L, "Meia Parcial", 25, Position.MEI, null, Foot.LEFT, 175, 10,
                LocalDate.of(2027, 12, 31), 10, false, AvailabilityStatus.ACTIVE, null,
                "Brasileirão Série B", 2027,
                true, 16, 15, 1300, 60.0, 3, null,
                0.25, null, // goalsPer90 present, assistsPer90 null
                0.10, 70.0,
                7.02, 0.7, 1.90, 84.0, 0.8, 0.6, 52.0, 1.4, null, null,
                2025, 22, 1800, DataConfidence.OFFICIAL, "API-Football v3", null,
                false, 0, null, null, null
        );

        PositionDiagnosisResponse meiRes = calculator.calculate(
                SANTA_CRUZ, Position.MEI, List.of(partialMei), List.of(), null
        );
        DiagnosedPlayerDto dMei = meiRes.players().get(0);
        assertThat(metricByKey(dMei, "goalInvolvementsPer90").value()).isNull();
        assertThat(metricByKey(dMei, "goalInvolvementsPer90").tier()).isEqualTo(MetricTier.UNAVAILABLE);
        assertThat(metricByKey(dMei, "avgRating").tier()).isEqualTo(MetricTier.SOLID);
    }

    @Test
    void newsRumorAloneMustNeverTriggerInsufficientDataWhenTechnicalMetricsAndContractsArePresent() {
        LocalDate contract2027 = LocalDate.of(2027, 11, 30);
        SquadPlayerDto g1 = buildGol(1L, "Goleiro 1", 28, 2200, 85.0, 2800, 7.05, 3.4, 75.0, 0.80, contract2027, DataConfidence.NEWS_RUMOR);
        SquadPlayerDto g2 = buildGol(2L, "Goleiro 2", 25, 650, 25.0, 1200, 6.75, 2.6, 68.0, 1.10, contract2027, DataConfidence.NEWS_RUMOR);
        SquadPlayerDto g3 = buildGol(3L, "Goleiro 3", 21, 500, 18.0, 0, 6.55, 2.3, 64.0, 52.0, contract2027, DataConfidence.NEWS_RUMOR);

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ, Position.GOL, List.of(g1, g2, g3), List.of(), null
        );

        assertThat(res.dataReliability().newsRumorRosterSourceCount()).isEqualTo(3);
        assertThat(res.dataReliability().hasInsufficientDataAlert()).isFalse();
        assertThat(res.issues()).isEmpty();
        assertThat(res.overallSeverity()).isEqualTo(Priority.LOW);
    }

    @Test
    void versatileCoverInLatShouldBeListedWithoutInflatingPrimaryHeadcount() {
        LocalDate contract2027 = LocalDate.of(2027, 12, 31);
        SquadPlayerDto lat1 = new SquadPlayerDto(
                70L, "Lateral 1", 27, Position.LAT, null, Foot.RIGHT, 178, 2,
                contract2027, 10, false, AvailabilityStatus.ACTIVE, null,
                "Brasileirão Série B", 2027,
                true, 20, 19, 1700, 65.0, 1, 3, 0.05, 0.16, 0.15, 72.0,
                6.90, 0.3, 1.25, 81.0, 1.9, 1.4, 57.0, 0.9, null, null,
                2025, 28, 2300, DataConfidence.OFFICIAL, "API-Football v3", null,
                false, 0, null, null, null
        );

        // ZAG with secondaryPosition = LAT (like Ricardo Graça in V22)
        SquadPlayerDto versatileZag = new SquadPlayerDto(
                71L, "Ricardo Graça", 29, Position.ZAG, Position.LAT, Foot.LEFT, 182, 4,
                contract2027, 10, false, AvailabilityStatus.ACTIVE, null,
                "Brasileirão Série B", 2027,
                true, 9, 8, 747, 21.84, 0, 0, 0.0, 0.0, 0.12, 40.75,
                null, null, null, null, null, null, null, null, null, null,
                2025, 10, 837, DataConfidence.NEWS_RUMOR, "Imprensa esportiva", null,
                false, 0, null, null, null
        );

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ,
                Position.LAT,
                List.of(lat1),
                List.of(versatileZag),
                null
        );

        assertThat(res.quantitativeCoverage().totalPrimaryPlayers()).isEqualTo(1);
        assertThat(res.quantitativeCoverage().idealCount()).isEqualTo(4);
        assertThat(res.quantitativeCoverage().versatileCoverCount()).isEqualTo(1);
        assertThat(res.quantitativeCoverage().hasGap()).isTrue();
        assertThat(res.versatileCoverPlayers()).hasSize(1);
        assertThat(res.versatileCoverPlayers().get(0).name()).isEqualTo("Ricardo Graça");
        assertThat(res.versatileCoverPlayers().get(0).primaryPosition()).isEqualTo(Position.ZAG);
    }

    @Test
    void goalkeeperGoalsConcededPer90UsesLowerIsBetterThresholds() {
        LocalDate contract2027 = LocalDate.of(2027, 11, 30);
        SquadPlayerDto gSolid = buildGol(80L, "Goleiro Sólido", 28, 1800, 80.0, 2200, 7.00, 3.3, 74.0, 0.75, contract2027, DataConfidence.OFFICIAL);
        SquadPlayerDto gRegular = buildGol(81L, "Goleiro Regular", 26, 900, 50.0, 1400, 6.65, 2.5, 65.0, 1.10, contract2027, DataConfidence.OFFICIAL);
        SquadPlayerDto gBelow = buildGol(82L, "Goleiro Abaixo", 24, 600, 30.0, 900, 6.30, 1.9, 60.0, 1.50, contract2027, DataConfidence.OFFICIAL);

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ, Position.GOL, List.of(gSolid, gRegular, gBelow), List.of(), null
        );

        assertThat(metricByKey(findByName(res, "Goleiro Sólido"), "goalsConcededPer90").tier()).isEqualTo(MetricTier.SOLID);
        assertThat(metricByKey(findByName(res, "Goleiro Regular"), "goalsConcededPer90").tier()).isEqualTo(MetricTier.REGULAR);
        assertThat(metricByKey(findByName(res, "Goleiro Abaixo"), "goalsConcededPer90").tier()).isEqualTo(MetricTier.BELOW);
    }

    @Test
    void provenMultiSeasonHistoryPreventsFalseQualitativeGapWhen2026IsShortOrIncomplete() {
        LocalDate contract2027 = LocalDate.of(2027, 11, 30);
        SquadPlayerDto matheusLike = buildGol(90L, "Goleiro Com Lastro", 31, 628, 20.0, 5072, null, 2.01, 85.0, 1.43, contract2027, DataConfidence.OFFICIAL);

        List<CareerSeasonDto> history = List.of(
                new CareerSeasonDto(2025, "CRB", "Serie B", 55, 5072, 0, 0, 7.52),
                new CareerSeasonDto(2024, "CRB", "Serie B", 56, 4860, 0, 0, 7.09),
                new CareerSeasonDto(2023, "Botafogo SP", "Serie B", 85, 6652, 0, 0, 7.16),
                new CareerSeasonDto(2022, "Londrina", "Serie B", 10, 833, 0, 0, 7.30)
        );

        PositionDiagnosisResponse res = calculator.calculate(
                SANTA_CRUZ, Position.GOL, List.of(matheusLike), List.of(), null,
                Map.of(90L, history)
        );

        assertThat(res.sportQuality().hasGap()).isFalse();
        assertThat(res.sportQuality().solidOrRegularStarterLevelCount()).isEqualTo(1);
        assertThat(res.issues().stream().noneMatch(i -> i.code() == DiagnosisIssueCode.QUALITATIVE_GAP)).isTrue();
    }

    private static DiagnosedPlayerDto findByName(PositionDiagnosisResponse res, String name) {
        return res.players().stream()
                .filter(p -> p.name().equals(name))
                .findFirst()
                .orElseThrow();
    }

    private static DiagnosisMetricDto metricByKey(DiagnosedPlayerDto player, String key) {
        return player.metrics().stream()
                .filter(m -> m.key().equals(key))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Metric not found: " + key));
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
                2027,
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

    private static SquadPlayerDto buildGol(
            Long id,
            String name,
            Integer age,
            Integer totalMinutes2026,
            Double minutesPct2026,
            Integer prevSeasonMinutes2025,
            Double avgRating,
            Double savesPer90,
            Double passAccuracy,
            Double goalsConcededPer90,
            LocalDate contractUntil,
            DataConfidence confidence
    ) {
        return new SquadPlayerDto(
                id,
                name,
                age,
                Position.GOL,
                null,
                Foot.RIGHT,
                191,
                1,
                contractUntil,
                contractUntil != null ? 10 : null,
                false,
                AvailabilityStatus.ACTIVE,
                null,
                "Brasileirão Série B",
                2027,
                true,
                Math.max(1, totalMinutes2026 / 90),
                Math.max(1, totalMinutes2026 / 90),
                totalMinutes2026,
                minutesPct2026,
                0,
                0,
                0.0,
                0.0,
                0.05,
                75.0,
                avgRating,
                null,
                null,
                passAccuracy,
                null,
                null,
                null,
                null,
                savesPer90,
                goalsConcededPer90,
                2025,
                prevSeasonMinutes2025 > 0 ? Math.max(1, prevSeasonMinutes2025 / 90) : 0,
                prevSeasonMinutes2025,
                confidence,
                "API-Football v3",
                null,
                false,
                0,
                null,
                null,
                null
        );
    }

    private static SquadPlayerDto buildYouth(Long id, String name, Position position) {
        return new SquadPlayerDto(
                id,
                name,
                null,
                position,
                null,
                null,
                null,
                null,
                null,
                null,
                false,
                AvailabilityStatus.ACTIVE,
                null,
                "Brasileirão Série B",
                2027,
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
