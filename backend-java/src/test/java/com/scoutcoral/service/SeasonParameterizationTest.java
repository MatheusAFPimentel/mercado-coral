package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import com.scoutcoral.dto.CareerSeasonDto;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.PositionDiagnosisResponse;
import com.scoutcoral.dto.PositionDiagnosisResponse.HierarchyRole;
import com.scoutcoral.dto.SquadPlayerDto;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class SeasonParameterizationTest {

    private static final ClubSummaryDto SANTA_CRUZ = new ClubSummaryDto(
            1L,
            "club-sta",
            "Santa Cruz FC",
            "STA",
            "PE",
            2
    );

    @Test
    void defaultCalculatorShouldUse2026And2025IdenticallyToLegacyBehavior() {
        PositionDiagnosisCalculator defaultCalc = new PositionDiagnosisCalculator();
        PositionDiagnosisCalculator explicit2026Calc = new PositionDiagnosisCalculator(
                new PlayerDiagnosisEvaluator(2026),
                new SectorNarrativeBuilder(2026),
                new MarketRecommendationBuilder()
        );

        SquadPlayerDto player = buildPlayer(1L, "Zagueiro 2026", 2026, 1200, 68.0, 2025, 1900, 7.05);
        PositionDiagnosisResponse a = defaultCalc.calculate(SANTA_CRUZ, Position.ZAG, List.of(player), List.of(), null, Map.of());
        PositionDiagnosisResponse b = explicit2026Calc.calculate(SANTA_CRUZ, Position.ZAG, List.of(player), List.of(), null, Map.of());

        assertThat(a).isEqualTo(b);
        assertThat(a.dataReliability().currentSeasonYear()).isEqualTo(2026);
        assertThat(a.dataReliability().prevSeasonYear()).isEqualTo(2025);
        assertThat(a.players().getFirst().hierarchyReason()).contains("Titular em 2026");
    }

    @Test
    void customSeason2027ShouldShiftCurrentPreviousAndHistoryWindowCoherently() {
        PositionDiagnosisCalculator calc2027 = new PositionDiagnosisCalculator(
                new PlayerDiagnosisEvaluator(2027),
                new SectorNarrativeBuilder(2027),
                new MarketRecommendationBuilder()
        );

        SquadPlayerDto starter2027 = buildPlayer(1L, "Zagueiro 2027", 2027, 1300, 72.0, 2026, 2000, 7.12);
        SquadPlayerDto legacy2026Only = buildPlayer(2L, "Zagueiro 2026", 2026, 1900, 75.0, null, null, 7.01);

        Map<Long, List<CareerSeasonDto>> history = Map.of(
                2L, List.of(
                        new CareerSeasonDto(2026, "Clube X", "Série B", 25, 1500, 1, 0, 7.01),
                        new CareerSeasonDto(2024, "Clube X", "Série B", 28, 2100, 2, 1, 7.05)
                )
        );

        PositionDiagnosisResponse resp = calc2027.calculate(
                SANTA_CRUZ,
                Position.ZAG,
                List.of(starter2027, legacy2026Only),
                List.of(),
                null,
                history
        );

        assertThat(resp.dataReliability().currentSeasonYear()).isEqualTo(2027);
        assertThat(resp.dataReliability().prevSeasonYear()).isEqualTo(2026);
        assertThat(resp.dataReliability().summary()).contains("Temporada 2027 + histórico 2026");
        assertThat(resp.players().get(0).hierarchyRole()).isEqualTo(HierarchyRole.STARTER);
        assertThat(resp.players().get(0).hierarchyReason()).contains("Titular em 2027");
        assertThat(resp.players().get(1).hierarchyRole()).isEqualTo(HierarchyRole.STARTER_CANDIDATE_PREV_SEASON);
        assertThat(resp.players().get(1).hierarchyReason()).contains("lastro alto em 2026");
        assertThat(resp.sportQuality().summary()).contains("2023–2026");
    }

    private static SquadPlayerDto buildPlayer(
            long id,
            String name,
            int statsYear,
            int minutes,
            double minutesPct,
            Integer prevYear,
            Integer prevMinutes,
            double rating
    ) {
        return new SquadPlayerDto(
                id,
                name,
                27,
                Position.ZAG,
                null,
                Foot.RIGHT,
                186,
                4,
                LocalDate.of(2027, 12, 31),
                12,
                false,
                AvailabilityStatus.ACTIVE,
                2,
                "Série B",
                2027,
                statsYear,
                "Série B",
                true,
                20,
                16,
                minutes,
                minutesPct,
                1,
                0,
                0.05,
                0.0,
                0.20,
                82.0,
                rating,
                0.20,
                0.35,
                85.0,
                1.9,
                1.7,
                63.0,
                0.3,
                null,
                null,
                prevYear,
                25,
                prevMinutes,
                DataConfidence.OFFICIAL,
                "API_FOOTBALL",
                null,
                false,
                0,
                null,
                null,
                null
        );
    }
}
