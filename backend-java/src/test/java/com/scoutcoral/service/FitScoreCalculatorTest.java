package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ScoutingProfile;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class FitScoreCalculatorTest {

    private final FitScoreCalculator calculator = new FitScoreCalculator();

    @Test
    void shouldRankHighMinuteFreeAgentStrikerAboveLowMinuteDvdTrap() {
        var reliableFreeAgent = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ATA, 25, 28, true, 82.0, 1500, 0.50, 0.15, 0.15, 85.0,
                AvailabilityStatus.FREE_AGENT, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 28.0, true, Foot.RIGHT, 1.0
        ));

        var lowMinutePlayer = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ATA, 25, 28, true, 16.0, 220, 0.70, 0.0, 0.20, 25.0,
                AvailabilityStatus.ACTIVE, 4, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 28.0, true, Foot.RIGHT, -4.0
        ));

        assertThat(reliableFreeAgent.totalScore()).isGreaterThan(80.0);
        assertThat(lowMinutePlayer.totalScore()).isLessThan(50.0);
        assertThat(reliableFreeAgent.totalScore()).isGreaterThan(lowMinutePlayer.totalScore());
        assertThat(reliableFreeAgent.breakdown().explanation()).contains("livre no mercado");
        assertThat(lowMinutePlayer.breakdown().explanation()).contains("alerta de baixa minutagem");
        assertThat(lowMinutePlayer.breakdown().riskAlerts())
                .anyMatch(a -> a.contains("< 450 min"))
                .anyMatch(a -> a.contains("Contrato vigente"));
    }

    @Test
    void shouldPenalizeAgeAndBudgetOverrunSmoothly() {
        var withinLimits = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.LAT, 25, 27, true, 75.0, 1300, 0.05, 0.25, 0.20, 82.0,
                AvailabilityStatus.EXPIRING, 2, 2, 2, 2,
                ScoutingProfile.BALANCED, false, 28.0, true, Foot.RIGHT, 0.0
        ));

        var overAgeAndBudget = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.LAT, 33, 27, true, 75.0, 1300, 0.05, 0.25, 0.20, 82.0,
                AvailabilityStatus.EXPIRING, 4, 2, 2, 2,
                ScoutingProfile.BALANCED, false, 28.0, true, Foot.RIGHT, 0.0
        ));

        assertThat(withinLimits.breakdown().ageScore()).isEqualTo(15.0);
        assertThat(overAgeAndBudget.breakdown().ageScore()).isZero();
        assertThat(overAgeAndBudget.breakdown().budgetFitScore()).isZero();
        assertThat(withinLimits.totalScore()).isGreaterThan(overAgeAndBudget.totalScore());
    }

    @Test
    void shouldApplySampleConfidencePenaltyWhenTotalMinutesBelow450() {
        var fullSample = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ATA, 24, 28, true, 60.0, 900, 0.50, 0.20, 0.10, 75.0,
                AvailabilityStatus.EXPIRING, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));

        var smallSample = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ATA, 24, 28, true, 60.0, 225, 0.50, 0.20, 0.10, 75.0,
                AvailabilityStatus.EXPIRING, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));

        assertThat(smallSample.breakdown().productionScore())
                .isCloseTo(fullSample.breakdown().productionScore() * 0.5, org.assertj.core.data.Offset.offset(0.05));
        assertThat(smallSample.breakdown().riskAlerts())
                .contains("Poucos minutos na temporada (< 450 min) — números por 90 min podem enganar.");
        assertThat(fullSample.breakdown().riskAlerts()).isEmpty();
    }

    @Test
    void shouldApplyDivisionTransitionFactorForLowerTiers() {
        var sameTier = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.PON, 24, 28, true, 70.0, 1200, 0.35, 0.25, 0.15, 80.0,
                AvailabilityStatus.EXPIRING, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));
        var oneTierBelow = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.PON, 24, 28, true, 70.0, 1200, 0.35, 0.25, 0.15, 80.0,
                AvailabilityStatus.EXPIRING, 2, 3, 3, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));
        var twoTiersBelow = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.PON, 24, 28, true, 70.0, 1200, 0.35, 0.25, 0.15, 80.0,
                AvailabilityStatus.EXPIRING, 2, 3, 4, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));

        assertThat(oneTierBelow.breakdown().productionScore())
                .isCloseTo(sameTier.breakdown().productionScore() * 0.88, org.assertj.core.data.Offset.offset(0.05));
        assertThat(twoTiersBelow.breakdown().productionScore())
                .isCloseTo(sameTier.breakdown().productionScore() * 0.78, org.assertj.core.data.Offset.offset(0.05));
        assertThat(oneTierBelow.breakdown().riskAlerts())
                .contains("Números feitos em divisão abaixo — validar adaptação.");
        assertThat(twoTiersBelow.breakdown().riskAlerts())
                .contains("Números feitos em divisão abaixo — validar adaptação.");
    }

    @Test
    void shouldComputeSquadFitComplementarityAndClampBetweenMinus6AndPlus6() {
        var perfectComplement = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ZAG, 23, 28, true, 75.0, 1400, 0.05, 0.05, 0.15, 82.0,
                AvailabilityStatus.EXPIRING, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 31.2, false, Foot.LEFT, 3.5
        ));
        assertThat(perfectComplement.breakdown().squadFitAdjustment()).isEqualTo(6.0);

        var secondaryMatch = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.LAT, 26, 28, true, 75.0, 1400, 0.05, 0.20, 0.15, 78.0,
                AvailabilityStatus.EXPIRING, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, true, 27.0, true, Foot.RIGHT, 0.0
        ));
        assertThat(secondaryMatch.breakdown().squadFitAdjustment()).isEqualTo(-4.0);
        assertThat(secondaryMatch.breakdown().riskAlerts())
                .contains("Atua aqui como posição secundária — validar encaixe tático.");
    }

    @Test
    void shouldHandleNullSalaryNullAgeAndMissingOfficialStatsGracefullyWithoutNpe() {
        var result = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.VOL,
                null,
                30,
                false,
                null,
                null,
                null,
                null,
                null,
                null,
                AvailabilityStatus.ACTIVE,
                null,
                2,
                2,
                2,
                ScoutingProfile.BALANCED,
                false,
                null,
                false,
                null,
                null
        ));

        var b = result.breakdown();
        assertThat(b.minutesScore()).isZero();
        assertThat(b.productionScore()).isZero();
        assertThat(b.ageScore()).isEqualTo(FitScoreCalculator.round2(0.5 * ScoutingProfile.BALANCED.getAgeWeight()));
        assertThat(b.budgetFitScore()).isEqualTo(FitScoreCalculator.round2(0.5 * ScoutingProfile.BALANCED.getBudgetWeight()));
        assertThat(b.riskAlerts())
                .contains("Sem estatísticas oficiais sincronizadas — aguardar ingestão API-Football.")
                .contains("Data de nascimento não confirmada — idade avaliada em neutro.")
                .contains("Faixa salarial não divulgada — orçamento avaliado em neutro.")
                .contains("Contrato vigente — exige negociação com o clube atual.");
        assertThat(b.explanation()).contains("aguardando estatísticas oficiais");
        assertThat(b.explanation()).doesNotContain("acima do teto salarial");
    }

    @Test
    void shouldGuaranteeExactSumWithout001RoundingDrift() {
        double[] minutesSamples = {33.33, 47.77, 68.69, 79.81, 91.13};
        for (double minPct : minutesSamples) {
            for (ScoutingProfile profile : ScoutingProfile.values()) {
                var result = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                        Position.MEI, 26, 29, true, minPct, 1100, 0.21, 0.27, 0.19, 71.37,
                        AvailabilityStatus.LOAN, 2, 3, 2, 2,
                        profile, false, 29.0, true, Foot.RIGHT, 1.0
                ));
                var b = result.breakdown();
                double manualSum = FitScoreCalculator.round2(
                        b.minutesScore() + b.productionScore() + b.ageScore()
                                + b.availabilityScore() + b.budgetFitScore() + b.squadFitAdjustment()
                );
                assertThat(result.totalScore()).isEqualTo(Math.max(0.0, Math.min(100.0, manualSum)));
            }
        }
    }

    @Test
    void shouldDifferentiateRankingsAcrossWinNowValueMarketAndYouthUpsideProfiles() {
        var winNowCandidate = new FitScoreCalculator.FitScoreInput(
                Position.ATA, 28, 29, true, 92.0, 1750, 0.55, 0.20, 0.10, 88.0,
                AvailabilityStatus.ACTIVE, 3, 3, 2, 2,
                ScoutingProfile.WIN_NOW, false, 28.0, true, Foot.RIGHT, 3.0
        );
        var bargainCandidate = new FitScoreCalculator.FitScoreInput(
                Position.ATA, 26, 29, true, 72.0, 1300, 0.35, 0.15, 0.15, 74.0,
                AvailabilityStatus.FREE_AGENT, 1, 3, 2, 2,
                ScoutingProfile.VALUE_MARKET, false, 28.0, true, Foot.RIGHT, 0.5
        );
        var youthCandidate = new FitScoreCalculator.FitScoreInput(
                Position.ATA, 21, 29, true, 75.0, 1350, 0.42, 0.18, 0.15, 78.0,
                AvailabilityStatus.LOAN, 2, 3, 2, 2,
                ScoutingProfile.YOUTH_UPSIDE, false, 28.0, true, Foot.RIGHT, 1.0
        );

        double winNowStar = calculator.calculate(winNowCandidate).totalScore();
        double winNowBargain = calculator.calculate(withProfile(bargainCandidate, ScoutingProfile.WIN_NOW)).totalScore();
        assertThat(winNowStar).isGreaterThan(winNowBargain);

        double valueBargain = calculator.calculate(bargainCandidate).totalScore();
        double valueStar = calculator.calculate(withProfile(winNowCandidate, ScoutingProfile.VALUE_MARKET)).totalScore();
        assertThat(valueBargain).isGreaterThan(valueStar);

        double youthProspect = calculator.calculate(youthCandidate).totalScore();
        double youthVeteran = calculator.calculate(withProfile(winNowCandidate, ScoutingProfile.YOUTH_UPSIDE)).totalScore();
        assertThat(youthProspect).isGreaterThan(youthVeteran);
    }

    private FitScoreCalculator.FitScoreInput withProfile(
            FitScoreCalculator.FitScoreInput in,
            ScoutingProfile profile
    ) {
        return new FitScoreCalculator.FitScoreInput(
                in.position(), in.age(), in.maxAge(), in.hasOfficialStats(), in.minutesPct(), in.totalMinutes(),
                in.goalsPer90(), in.assistsPer90(), in.cardsPer90(), in.consistencyScore(),
                in.availabilityStatus(), in.salaryTierEstimate(), in.maxSalaryTier(),
                in.candidateCompTier(), in.targetClubTier(), profile,
                in.isSecondaryPositionMatch(), in.sectorAvgAge(), in.sectorHasLeftFooted(),
                in.preferredFoot(), in.deltaProduction()
        );
    }
}
