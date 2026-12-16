package com.scoutcoral.service;

import com.scoutcoral.domain.MarketRealism;
import com.scoutcoral.domain.PlayerSeasonSummary;
import com.scoutcoral.domain.PlayerStint;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Classifies market realism objectively from real competition tier, club profile,
 * playing time, goal contributions, and average rating — never inventing salaries.
 */
public final class MarketRealismClassifier {

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
    private static final Pattern COMBINING_DIACRITICS = Pattern.compile("\\p{M}+");

    private static final List<String> SERIE_A_ELITE_CLUB_TOKENS = List.of(
            "palmeiras",
            "flamengo",
            "botafogo",
            "atletico-mg",
            "atletico mg",
            "atletico mineiro",
            "cruzeiro",
            "sao paulo",
            "corinthians",
            "santos",
            "fluminense",
            "internacional",
            "gremio",
            "bahia",
            "vasco",
            "bragantino"
    );

    public record Classification(MarketRealism realism, String reason) {}

    private MarketRealismClassifier() {}

    public static Classification classify(PlayerStint stint, PlayerSeasonSummary summary, Integer age) {
        Integer tierLevel = stint.getSeason().getCompetition().getTierLevel();
        String clubName = stint.getClub().getName();

        int matchesStarted = summary != null && summary.getMatchesStarted() != null ? summary.getMatchesStarted() : 0;
        int goals = summary != null && summary.getGoals() != null ? summary.getGoals() : 0;
        int assists = summary != null && summary.getAssists() != null ? summary.getAssists() : 0;
        int totalMinutes = summary != null && summary.getTotalMinutes() != null ? summary.getTotalMinutes() : 0;
        Double avgRating = summary != null ? PlayerMetricsMapper.toDouble(summary.getAvgRating()) : null;

        return classify(tierLevel, clubName, age, matchesStarted, goals, assists, totalMinutes, avgRating);
    }

    public static Classification classify(
            Integer tierLevel,
            String clubName,
            Integer age,
            int matchesStarted,
            int goals,
            int assists,
            int totalMinutes,
            Double avgRating
    ) {
        if (tierLevel == null || tierLevel != 1) {
            if (tierLevel != null && tierLevel >= 3) {
                return new Classification(
                        MarketRealism.REALISTIC,
                        "Atleta de divisão inferior compatível com a realidade do Santa Cruz."
                );
            }
            return new Classification(
                    MarketRealism.REALISTIC,
                    "Atleta da Série B compatível com o patamar competitivo do clube."
            );
        }

        boolean eliteClub = isSerieAEliteClub(clubName);
        int goalContributions = goals + assists;

        // 1. UNREALISTIC
        if (matchesStarted >= 10) {
            return new Classification(
                    MarketRealism.UNREALISTIC,
                    "Perfil elite Série A — titular frequente na 1ª divisão (" + matchesStarted + " jogos como titular)."
            );
        }
        if (goalContributions >= 5) {
            return new Classification(
                    MarketRealism.UNREALISTIC,
                    "Perfil elite Série A — protagonista ofensivo na 1ª divisão (" + goals + "G/" + assists + "A)."
            );
        }
        if (avgRating != null && avgRating >= 7.05 && totalMinutes >= 700) {
            return new Classification(
                    MarketRealism.UNREALISTIC,
                    String.format(
                            PT_BR,
                            "Perfil elite Série A — alto rendimento consolidado na 1ª divisão (nota %.2f em %d min).",
                            avgRating,
                            totalMinutes
                    )
            );
        }
        if (eliteClub && age != null && age >= 24 && matchesStarted >= 6) {
            return new Classification(
                    MarketRealism.UNREALISTIC,
                    "Perfil elite Série A — atleta consolidado em clube da 1ª divisão (" + clubName + ", " + age + " anos, " + matchesStarted + " titularidades)."
            );
        }

        // 2. STRETCH
        if (eliteClub && age != null && age >= 24) {
            return new Classification(
                    MarketRealism.STRETCH,
                    "Negociação complexa: atleta de " + age + " anos com vínculo em clube da elite da Série A (" + clubName + ")."
            );
        }
        if (matchesStarted >= 7) {
            return new Classification(
                    MarketRealism.STRETCH,
                    "Negociação complexa: presença regular na Série A (" + matchesStarted + " jogos como titular)."
            );
        }
        if (avgRating != null && avgRating >= 6.95 && totalMinutes >= 500) {
            return new Classification(
                    MarketRealism.STRETCH,
                    String.format(
                            PT_BR,
                            "Negociação complexa: bom rendimento na Série A (nota %.2f em %d min).",
                            avgRating,
                            totalMinutes
                    )
            );
        }

        // 3. REALISTIC
        if (age != null && age <= 23 && matchesStarted <= 6 && goalContributions <= 3) {
            return new Classification(
                    MarketRealism.REALISTIC,
                    "Perfil realista de empréstimo Sub-23 na Série A (" + matchesStarted + " titularidades, buscando rodagem)."
            );
        }
        if (!eliteClub && matchesStarted <= 6 && goalContributions <= 4) {
            return new Classification(
                    MarketRealism.REALISTIC,
                    "Perfil realista de empréstimo/rodagem da Série A (" + clubName + ", " + matchesStarted + " titularidades)."
            );
        }

        return new Classification(
                MarketRealism.STRETCH,
                "Negociação complexa na Série A (" + clubName + ") — validar viabilidade de empréstimo."
        );
    }

    public static boolean isSerieAEliteClub(String clubName) {
        if (clubName == null || clubName.isBlank()) {
            return false;
        }
        String normalized = normalize(clubName);
        for (String token : SERIE_A_ELITE_CLUB_TOKENS) {
            if (normalized.contains(token)) {
                return true;
            }
        }
        return false;
    }

    private static String normalize(String raw) {
        String decomposed = Normalizer.normalize(raw.trim(), Normalizer.Form.NFD);
        return COMBINING_DIACRITICS.matcher(decomposed).replaceAll("").toLowerCase(Locale.ROOT);
    }
}
