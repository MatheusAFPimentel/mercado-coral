package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ScoutingProfile;
import com.scoutcoral.service.FitScoreCalculator.ModernKpis;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.data.Offset.offset;

class FitScoreCalculatorTest {

    private final FitScoreCalculator calculator = new FitScoreCalculator();
    private static final LocalDate KNOWN_CONTRACT = LocalDate.of(2027, 12, 31);

    @Test
    void shouldRankHighMinuteFreeAgentStrikerAboveLowMinuteDvdTrap() {
        var reliableFreeAgent = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ATA, 25, 28, true, 82.0, 1500, 0.50, 0.15, 0.15, 85.0,
                ModernKpis.empty(),
                AvailabilityStatus.FREE_AGENT, null, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 28.0, true, Foot.RIGHT, 1.0
        ));

        var lowMinutePlayer = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ATA, 25, 28, true, 16.0, 220, 0.70, 0.0, 0.20, 25.0,
                ModernKpis.empty(),
                AvailabilityStatus.ACTIVE, KNOWN_CONTRACT, 4, 3, 2, 2,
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
                ModernKpis.empty(),
                AvailabilityStatus.EXPIRING, KNOWN_CONTRACT, 2, 2, 2, 2,
                ScoutingProfile.BALANCED, false, 28.0, true, Foot.RIGHT, 0.0
        ));

        var overAgeAndBudget = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.LAT, 33, 27, true, 75.0, 1300, 0.05, 0.25, 0.20, 82.0,
                ModernKpis.empty(),
                AvailabilityStatus.EXPIRING, KNOWN_CONTRACT, 4, 2, 2, 2,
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
                ModernKpis.empty(),
                AvailabilityStatus.EXPIRING, KNOWN_CONTRACT, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));

        var smallSample = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ATA, 24, 28, true, 60.0, 225, 0.50, 0.20, 0.10, 75.0,
                ModernKpis.empty(),
                AvailabilityStatus.EXPIRING, KNOWN_CONTRACT, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));

        assertThat(smallSample.breakdown().productionScore())
                .isCloseTo(fullSample.breakdown().productionScore() * 0.5, offset(0.05));
        assertThat(smallSample.breakdown().riskAlerts())
                .contains("Poucos minutos na temporada (< 450 min) — números por 90 min podem enganar.");
        assertThat(fullSample.breakdown().riskAlerts()).isEmpty();
    }

    @Test
    void shouldApplyDivisionTransitionFactorForLowerTiers() {
        var sameTier = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.PON, 24, 28, true, 70.0, 1200, 0.35, 0.25, 0.15, 80.0,
                ModernKpis.empty(),
                AvailabilityStatus.EXPIRING, KNOWN_CONTRACT, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));
        var oneTierBelow = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.PON, 24, 28, true, 70.0, 1200, 0.35, 0.25, 0.15, 80.0,
                ModernKpis.empty(),
                AvailabilityStatus.EXPIRING, KNOWN_CONTRACT, 2, 3, 3, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));
        var twoTiersBelow = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.PON, 24, 28, true, 70.0, 1200, 0.35, 0.25, 0.15, 80.0,
                ModernKpis.empty(),
                AvailabilityStatus.EXPIRING, KNOWN_CONTRACT, 2, 3, 4, 2,
                ScoutingProfile.BALANCED, false, 27.0, true, Foot.RIGHT, 0.0
        ));

        assertThat(oneTierBelow.breakdown().productionScore())
                .isCloseTo(sameTier.breakdown().productionScore() * 0.88, offset(0.05));
        assertThat(twoTiersBelow.breakdown().productionScore())
                .isCloseTo(sameTier.breakdown().productionScore() * 0.78, offset(0.05));
        assertThat(oneTierBelow.breakdown().riskAlerts())
                .contains("Números feitos em divisão abaixo — validar adaptação.");
        assertThat(twoTiersBelow.breakdown().riskAlerts())
                .contains("Números feitos em divisão abaixo — validar adaptação.");
    }

    @Test
    void shouldComputeSquadFitComplementarityAndClampBetweenMinus6AndPlus6() {
        var perfectComplement = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ZAG, 23, 28, true, 75.0, 1400, 0.05, 0.05, 0.15, 82.0,
                ModernKpis.empty(),
                AvailabilityStatus.EXPIRING, KNOWN_CONTRACT, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 31.2, false, Foot.LEFT, 3.5
        ));
        assertThat(perfectComplement.breakdown().squadFitAdjustment()).isEqualTo(6.0);

        var secondaryMatch = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.LAT, 26, 28, true, 75.0, 1400, 0.05, 0.20, 0.15, 78.0,
                ModernKpis.empty(),
                AvailabilityStatus.EXPIRING, KNOWN_CONTRACT, 2, 3, 2, 2,
                ScoutingProfile.BALANCED, true, 27.0, true, Foot.RIGHT, 0.0
        ));
        assertThat(secondaryMatch.breakdown().squadFitAdjustment()).isEqualTo(-4.0);
        assertThat(secondaryMatch.breakdown().riskAlerts())
                .contains("Atua aqui como posição secundária — validar encaixe tático.");
    }

    @Test
    void shouldHandleNullSalaryNullContractNullAgeAndMissingOfficialStatsHonestlyWithoutFakeScores() {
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
                ModernKpis.empty(),
                AvailabilityStatus.ACTIVE,
                null,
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
        assertThat(b.availabilityScore()).isNull();
        assertThat(b.budgetFitScore()).isNull();
        assertThat(b.availabilityMaxWeight()).isZero();
        assertThat(b.budgetMaxWeight()).isZero();

        double weightSum = FitScoreCalculator.round2(
                b.minutesMaxWeight() + b.productionMaxWeight() + b.ageMaxWeight()
                        + b.availabilityMaxWeight() + b.budgetMaxWeight()
        );
        assertThat(weightSum).isEqualTo(100.0);
        assertThat(b.ageScore()).isEqualTo(FitScoreCalculator.round2(0.5 * b.ageMaxWeight()));

        assertThat(b.missingDataNotes())
                .contains("Salário não divulgado — peso redistribuído para desempenho em campo")
                .contains("Fim de contrato não público — validar no BID/CBF ou com agente");
        assertThat(b.riskAlerts())
                .contains("Sem estatísticas oficiais sincronizadas — aguardar ingestão API-Football.")
                .contains("Data de nascimento não confirmada — idade avaliada em neutro.");
        assertThat(b.explanation()).contains("aguardando estatísticas oficiais");
        assertThat(b.explanation()).doesNotContain("acima do teto salarial");
    }

    @Test
    void shouldRedistributeWeightsToExact100WhenBudgetAndOrContractMissingAcrossAllProfiles() {
        for (ScoutingProfile profile : ScoutingProfile.values()) {
            // Case 1: only salary missing (contract known via EXPIRING)
            var noSalary = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                    Position.ZAG, 26, 29, true, 78.0, 1400, 0.05, 0.02, 0.15, 80.0,
                    ModernKpis.empty(),
                    AvailabilityStatus.EXPIRING, null, null, 3, 2, 2,
                    profile, false, 28.0, true, Foot.RIGHT, 0.5
            ));
            var b1 = noSalary.breakdown();
            assertThat(b1.budgetMaxWeight()).isZero();
            assertThat(b1.budgetFitScore()).isNull();
            assertThat(b1.availabilityMaxWeight()).isEqualTo(profile.getAvailabilityWeight());
            assertThat(b1.availabilityScore()).isNotNull();
            assertThat(FitScoreCalculator.round2(
                    b1.minutesMaxWeight() + b1.productionMaxWeight() + b1.ageMaxWeight()
                            + b1.availabilityMaxWeight() + b1.budgetMaxWeight()
            )).isEqualTo(100.0);
            assertThat(b1.missingDataNotes())
                    .containsExactly("Salário não divulgado — peso redistribuído para desempenho em campo");

            // Case 2: only contract missing (ACTIVE + contractUntil == null, salary known)
            var noContract = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                    Position.ZAG, 26, 29, true, 78.0, 1400, 0.05, 0.02, 0.15, 80.0,
                    ModernKpis.empty(),
                    AvailabilityStatus.ACTIVE, null, 2, 3, 2, 2,
                    profile, false, 28.0, true, Foot.RIGHT, 0.5
            ));
            var b2 = noContract.breakdown();
            assertThat(b2.availabilityMaxWeight()).isZero();
            assertThat(b2.availabilityScore()).isNull();
            assertThat(b2.budgetMaxWeight()).isEqualTo(profile.getBudgetWeight());
            assertThat(b2.budgetFitScore()).isNotNull();
            assertThat(FitScoreCalculator.round2(
                    b2.minutesMaxWeight() + b2.productionMaxWeight() + b2.ageMaxWeight()
                            + b2.availabilityMaxWeight() + b2.budgetMaxWeight()
            )).isEqualTo(100.0);
            assertThat(b2.missingDataNotes())
                    .containsExactly("Fim de contrato não público — validar no BID/CBF ou com agente");

            // Case 3: both salary and contract missing (standard public API-Football market athlete)
            var bothMissing = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                    Position.ZAG, 26, 29, true, 78.0, 1400, 0.05, 0.02, 0.15, 80.0,
                    ModernKpis.empty(),
                    AvailabilityStatus.ACTIVE, null, null, 3, 2, 2,
                    profile, false, 28.0, true, Foot.RIGHT, 0.5
            ));
            var b3 = bothMissing.breakdown();
            assertThat(b3.availabilityMaxWeight()).isZero();
            assertThat(b3.budgetMaxWeight()).isZero();
            assertThat(b3.availabilityScore()).isNull();
            assertThat(b3.budgetFitScore()).isNull();
            assertThat(FitScoreCalculator.round2(
                    b3.minutesMaxWeight() + b3.productionMaxWeight() + b3.ageMaxWeight()
            )).isEqualTo(100.0);
            assertThat(bothMissing.totalScore()).isEqualTo(FitScoreCalculator.round2(
                    b3.minutesScore() + b3.productionScore() + b3.ageScore() + b3.squadFitAdjustment()
            ));
            assertThat(b3.missingDataNotes()).hasSize(2);
        }
    }

    @Test
    void shouldUseModernKpisInPositionalProductionAndFallbackCleanlyWhenNull() {
        // Defender with strong duels, tackles, interceptions, pass accuracy and rating
        var eliteDefenderKpis = new ModernKpis(7.10, 0.10, 0.25, 89.0, 2.10, 1.60, 67.5, 0.30, 0.0);
        var weakDefenderKpis = new ModernKpis(6.10, 0.0, 0.05, 68.0, 0.50, 0.30, 44.0, 0.0, 0.0);

        double eliteZag = calculator.calculateBaseProductionScore(Position.ZAG, 0.05, 0.0, 0.15, 75.0, eliteDefenderKpis);
        double weakZag = calculator.calculateBaseProductionScore(Position.ZAG, 0.05, 0.0, 0.15, 75.0, weakDefenderKpis);
        double fallbackZag = calculator.calculateBaseProductionScore(Position.ZAG, 0.05, 0.0, 0.15, 75.0, ModernKpis.empty());
        double legacyZag = calculator.calculateBaseProductionScore(Position.ZAG, 0.05, 0.0, 0.15, 75.0);

        assertThat(eliteZag).isGreaterThan(weakZag + 5.0);
        assertThat(fallbackZag).isEqualTo(legacyZag);

        // Full calculation populates concrete data-driven strengths
        var zagResult = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.ZAG, 24, 29, true, 85.0, 1800, 0.05, 0.0, 0.15, 82.0,
                eliteDefenderKpis,
                AvailabilityStatus.ACTIVE, null, null, 3, 2, 2,
                ScoutingProfile.BALANCED, false, 30.5, false, Foot.LEFT, 3.0
        ));
        assertThat(zagResult.breakdown().strengths())
                .anyMatch(s -> s.contains("Alta minutagem"))
                .anyMatch(s -> s.contains("Nota média sólida"))
                .anyMatch(s -> s.contains("duelos"))
                .anyMatch(s -> s.contains("desarmes/90"))
                .anyMatch(s -> s.contains("saída de bola"));

        // Goalkeeper with high savesPer90 outperforms goalkeeper with low savesPer90
        var activeGk = new ModernKpis(7.05, null, 0.1, 82.0, null, null, null, null, 3.20);
        var passiveGk = new ModernKpis(6.20, null, 0.0, 60.0, null, null, null, null, 0.90);
        assertThat(calculator.calculateBaseProductionScore(Position.GOL, 0.0, 0.0, 0.05, 75.0, activeGk))
                .isGreaterThan(calculator.calculateBaseProductionScore(Position.GOL, 0.0, 0.0, 0.05, 75.0, passiveGk));
    }

    @Test
    void shouldGuaranteeExactSumWithout001RoundingDrift() {
        double[] minutesSamples = {33.33, 47.77, 68.69, 79.81, 91.13};
        for (double minPct : minutesSamples) {
            for (ScoutingProfile profile : ScoutingProfile.values()) {
                var result = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                        Position.MEI, 26, 29, true, minPct, 1100, 0.21, 0.27, 0.19, 71.37,
                        new ModernKpis(6.95, 0.85, 1.75, 83.0, 1.10, 0.60, 52.0, 1.40, 0.0),
                        AvailabilityStatus.LOAN, KNOWN_CONTRACT, 2, 3, 2, 2,
                        profile, false, 29.0, true, Foot.RIGHT, 1.0
                ));
                var b = result.breakdown();
                double manualSum = FitScoreCalculator.round2(
                        b.minutesScore() + b.productionScore() + b.ageScore()
                                + (b.availabilityScore() != null ? b.availabilityScore() : 0.0)
                                + (b.budgetFitScore() != null ? b.budgetFitScore() : 0.0)
                                + b.squadFitAdjustment()
                );
                assertThat(result.totalScore()).isEqualTo(Math.max(0.0, Math.min(100.0, manualSum)));
            }
        }
    }

    @Test
    void shouldDifferentiateRankingsAcrossWinNowValueMarketAndYouthUpsideProfiles() {
        var winNowCandidate = new FitScoreCalculator.FitScoreInput(
                Position.ATA, 28, 29, true, 92.0, 1750, 0.55, 0.20, 0.10, 88.0,
                ModernKpis.empty(),
                AvailabilityStatus.ACTIVE, KNOWN_CONTRACT, 3, 3, 2, 2,
                ScoutingProfile.WIN_NOW, false, 28.0, true, Foot.RIGHT, 3.0
        );
        var bargainCandidate = new FitScoreCalculator.FitScoreInput(
                Position.ATA, 26, 29, true, 72.0, 1300, 0.35, 0.15, 0.15, 74.0,
                ModernKpis.empty(),
                AvailabilityStatus.FREE_AGENT, null, 1, 3, 2, 2,
                ScoutingProfile.VALUE_MARKET, false, 28.0, true, Foot.RIGHT, 0.5
        );
        var youthCandidate = new FitScoreCalculator.FitScoreInput(
                Position.ATA, 21, 29, true, 75.0, 1350, 0.42, 0.18, 0.15, 78.0,
                ModernKpis.empty(),
                AvailabilityStatus.LOAN, KNOWN_CONTRACT, 2, 3, 2, 2,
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

    @Test
    void shouldScoreHigherTierSerieALoanProfileFairlyWithoutLowMinuteDvdTrapPenalty() {
        var serieAModernKpis = new ModernKpis(7.10, 0.80, 1.50, 84.0, 1.70, 1.10, 58.0, 1.40, 0.0);

        var serieALoanCandidate = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.MEI, 23, 29, true, 28.0, 380, 0.25, 0.25, 0.15, 76.0,
                serieAModernKpis,
                AvailabilityStatus.ACTIVE, null, null, 3, 1, 2,
                ScoutingProfile.BALANCED, false, 28.0, true, Foot.RIGHT, 1.0
        ));

        var serieCSameMinutesCandidate = calculator.calculate(new FitScoreCalculator.FitScoreInput(
                Position.MEI, 23, 29, true, 28.0, 380, 0.25, 0.25, 0.15, 76.0,
                serieAModernKpis,
                AvailabilityStatus.ACTIVE, null, null, 3, 3, 2,
                ScoutingProfile.BALANCED, false, 28.0, true, Foot.RIGHT, 1.0
        ));

        assertThat(serieALoanCandidate.totalScore()).isGreaterThanOrEqualTo(75.0);
        assertThat(serieALoanCandidate.totalScore()).isGreaterThan(serieCSameMinutesCandidate.totalScore() + 20.0);
        assertThat(serieALoanCandidate.breakdown().strengths())
                .contains("Atuou na Série A (nível competitivo acima da Série B)");
        assertThat(serieALoanCandidate.breakdown().explanation())
                .doesNotContain("alerta de baixa minutagem");
        assertThat(serieALoanCandidate.breakdown().riskAlerts())
                .noneMatch(a -> a.contains("Poucos minutos na temporada"));

        assertThat(serieCSameMinutesCandidate.breakdown().explanation())
                .contains("alerta de baixa minutagem");
        assertThat(serieCSameMinutesCandidate.breakdown().riskAlerts())
                .anyMatch(a -> a.contains("< 450 min"));
    }

    private FitScoreCalculator.FitScoreInput withProfile(
            FitScoreCalculator.FitScoreInput in,
            ScoutingProfile profile
    ) {
        return new FitScoreCalculator.FitScoreInput(
                in.position(), in.age(), in.maxAge(), in.hasOfficialStats(), in.minutesPct(), in.totalMinutes(),
                in.goalsPer90(), in.assistsPer90(), in.cardsPer90(), in.consistencyScore(),
                in.modernKpis(),
                in.availabilityStatus(), in.contractUntil(), in.salaryTierEstimate(), in.maxSalaryTier(),
                in.candidateCompTier(), in.targetClubTier(), profile,
                in.isSecondaryPositionMatch(), in.sectorAvgAge(), in.sectorHasLeftFooted(),
                in.preferredFoot(), in.deltaProduction()
        );
    }
}
