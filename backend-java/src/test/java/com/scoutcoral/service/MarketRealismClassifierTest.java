package com.scoutcoral.service;

import com.scoutcoral.domain.MarketRealism;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class MarketRealismClassifierTest {

    @Test
    void shouldClassifySerieBAndSerieCAsRealistic() {
        var serieB = MarketRealismClassifier.classify(2, "CRB", 27, 25, 8, 5, 2200, 7.35);
        var serieC = MarketRealismClassifier.classify(3, "Tombense", 26, 18, 6, 3, 1600, 7.20);

        assertThat(serieB.realism()).isEqualTo(MarketRealism.REALISTIC);
        assertThat(serieC.realism()).isEqualTo(MarketRealism.REALISTIC);
    }

    @Test
    void shouldClassifySerieAProtagonistsAsUnrealistic() {
        var frequentStarter = MarketRealismClassifier.classify(1, "Mirassol", 22, 10, 0, 0, 900, 6.70);
        var highGoalContrib = MarketRealismClassifier.classify(1, "Palmeiras", 21, 5, 4, 1, 450, 7.00);
        var highRatingAndMins = MarketRealismClassifier.classify(1, "Fortaleza", 23, 6, 1, 1, 720, 7.05);
        var eliteExperiencedStarter = MarketRealismClassifier.classify(1, "Santos", 26, 6, 1, 1, 510, 6.85);

        assertThat(frequentStarter.realism()).isEqualTo(MarketRealism.UNREALISTIC);
        assertThat(highGoalContrib.realism()).isEqualTo(MarketRealism.UNREALISTIC);
        assertThat(highRatingAndMins.realism()).isEqualTo(MarketRealism.UNREALISTIC);
        assertThat(eliteExperiencedStarter.realism()).isEqualTo(MarketRealism.UNREALISTIC);

        assertThat(frequentStarter.reason())
                .contains("Perfil elite Série A — titular frequente na 1ª divisão")
                .doesNotContainIgnoringCase("fora da realidade");
        assertThat(highGoalContrib.reason())
                .contains("Perfil elite Série A")
                .doesNotContainIgnoringCase("fora da realidade");
        assertThat(highRatingAndMins.reason())
                .contains("Perfil elite Série A")
                .doesNotContainIgnoringCase("fora da realidade");
        assertThat(eliteExperiencedStarter.reason())
                .contains("Perfil elite Série A")
                .doesNotContainIgnoringCase("fora da realidade");
    }

    @Test
    void shouldClassifySerieAStretchTargets() {
        var eliteOlderLowMins = MarketRealismClassifier.classify(1, "São Paulo", 25, 2, 0, 0, 180, 6.60);
        var regularMidTable = MarketRealismClassifier.classify(1, "Mirassol", 22, 8, 1, 0, 680, 6.75);
        var solidRatingAndMins = MarketRealismClassifier.classify(1, "Juventude", 22, 5, 1, 1, 520, 6.96);

        assertThat(eliteOlderLowMins.realism()).isEqualTo(MarketRealism.STRETCH);
        assertThat(regularMidTable.realism()).isEqualTo(MarketRealism.STRETCH);
        assertThat(solidRatingAndMins.realism()).isEqualTo(MarketRealism.STRETCH);
    }

    @Test
    void shouldClassifySerieALoanProfilesAsRealistic() {
        var eliteYoungLoan = MarketRealismClassifier.classify(1, "Flamengo", 21, 3, 1, 1, 280, 6.80);
        var nonEliteDepth = MarketRealismClassifier.classify(1, "Mirassol", 26, 4, 1, 1, 360, 6.75);

        assertThat(eliteYoungLoan.realism()).isEqualTo(MarketRealism.REALISTIC);
        assertThat(nonEliteDepth.realism()).isEqualTo(MarketRealism.REALISTIC);
    }

    @Test
    void shouldDetectG12EliteClubsCaseAndAccentInsensitive() {
        assertThat(MarketRealismClassifier.isSerieAEliteClub("Palmeiras")).isTrue();
        assertThat(MarketRealismClassifier.isSerieAEliteClub("Atlético-MG")).isTrue();
        assertThat(MarketRealismClassifier.isSerieAEliteClub("Atletico-MG")).isTrue();
        assertThat(MarketRealismClassifier.isSerieAEliteClub("São Paulo")).isTrue();
        assertThat(MarketRealismClassifier.isSerieAEliteClub("Grêmio")).isTrue();
        assertThat(MarketRealismClassifier.isSerieAEliteClub("Vasco DA Gama")).isTrue();
        assertThat(MarketRealismClassifier.isSerieAEliteClub("RB Bragantino")).isTrue();
        assertThat(MarketRealismClassifier.isSerieAEliteClub("Mirassol")).isFalse();
        assertThat(MarketRealismClassifier.isSerieAEliteClub("Juventude")).isFalse();
    }
}
