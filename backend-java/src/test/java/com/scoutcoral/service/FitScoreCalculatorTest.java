package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Position;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class FitScoreCalculatorTest {

    private final FitScoreCalculator calculator = new FitScoreCalculator();

    @Test
    void shouldRankHighMinuteFreeAgentStrikerAboveLowMinuteDvdTrap() {
        var reliableFreeAgent = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ATA,
                25,
                28,
                82.0,
                0.50,
                0.15,
                0.15,
                85.0,
                AvailabilityStatus.FREE_AGENT,
                2,
                3,
                2
        ));

        var lowMinutePlayer = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ATA,
                25,
                28,
                16.0,
                0.70,
                0.0,
                0.20,
                25.0,
                AvailabilityStatus.ACTIVE,
                4,
                3,
                2
        ));

        assertThat(reliableFreeAgent.totalScore()).isGreaterThan(80.0);
        assertThat(lowMinutePlayer.totalScore()).isLessThan(50.0);
        assertThat(reliableFreeAgent.totalScore()).isGreaterThan(lowMinutePlayer.totalScore());
        assertThat(reliableFreeAgent.breakdown().explanation()).contains("livre no mercado");
        assertThat(lowMinutePlayer.breakdown().explanation()).contains("alerta de baixa minutagem");
    }

    @Test
    void shouldPenalizeAgeAndBudgetOverrunSmoothly() {
        var withinLimits = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.LAT, 25, 27, 75.0, 0.05, 0.25, 0.20, 82.0,
                AvailabilityStatus.EXPIRING, 2, 2, 2
        ));

        var overAgeAndBudget = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.LAT, 33, 27, 75.0, 0.05, 0.25, 0.20, 82.0,
                AvailabilityStatus.EXPIRING, 4, 2, 2
        ));

        assertThat(withinLimits.breakdown().ageScore()).isEqualTo(15.0);
        assertThat(overAgeAndBudget.breakdown().ageScore()).isZero();
        assertThat(overAgeAndBudget.breakdown().budgetFitScore()).isZero();
        assertThat(withinLimits.totalScore()).isGreaterThan(overAgeAndBudget.totalScore());
    }
}
