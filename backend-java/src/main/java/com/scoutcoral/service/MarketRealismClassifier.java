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
            "atletico-mg",
            "atletico mg",
            "atletico mineiro",
            "cruzeiro",
            "sao paulo",
            "corinthians",
            "santos",
            "fluminense",
            "gremio",
            "bahia",
            "vasco",
            "bragantino",
            "athletico",
            "fortaleza"
    );

    public record Classification(MarketRealism realism, String reason) {}

    private MarketRealismClassifier() {}

    public static Classification classify(PlayerStint stint, PlayerSeasonSummary summary, Integer age) {
        Integer tierLevel = stint.getSeason().getCompetition().getTierLevel();
        String country = stint.getSeason().getCompetition().getCountry();
        String clubName = stint.getClub().getName();

        int matchesStarted = summary != null && summary.getMatchesStarted() != null ? summary.getMatchesStarted() : 0;
        int goals = summary != null && summary.getGoals() != null ? summary.getGoals() : 0;
        int assists = summary != null && summary.getAssists() != null ? summary.getAssists() : 0;
        int totalMinutes = summary != null && summary.getTotalMinutes() != null ? summary.getTotalMinutes() : 0;
        Double avgRating = summary != null ? PlayerMetricsMapper.toDouble(summary.getAvgRating()) : null;

        if (isForeignMarket(country) && (tierLevel == null || tierLevel >= 2)) {
            return new Classification(
                    MarketRealism.REALISTIC,
                    "Atleta do mercado sul-americano compatível com a folha do Santa Cruz (~R$ 2M/mês)."
            );
        }

        return classify(tierLevel, clubName, age, matchesStarted, goals, assists, totalMinutes, avgRating);
    }

    public static boolean isForeignMarket(String country) {
        if (country == null || country.isBlank()) {
            return false;
        }
        String trimmed = country.trim();
        return !trimmed.equalsIgnoreCase("Brazil") && !trimmed.equalsIgnoreCase("Brasil");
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
        boolean eliteClub = (tierLevel == null || tierLevel != 2) && isSerieAEliteClub(clubName);

        // Clubes de elite da Série A (G12 + SAFs de folha alta) passam SEMPRE pela régua rigorosa,
        // mesmo quando o recorte estatístico vem de Estadual (Paulistão, Carioca, etc., tier 3).
        // Clubes que disputam a Série B em 2027 (tierLevel == 2) são avaliados como Série B.
        if (!eliteClub && (tierLevel == null || tierLevel != 1)) {
            if (tierLevel != null && tierLevel >= 3) {
                return new Classification(
                        MarketRealism.REALISTIC,
                        "Atleta de divisão/liga compatível com a realidade do Santa Cruz."
                );
            }
            return new Classification(
                    MarketRealism.REALISTIC,
                    "Atleta da Série B compatível com o patamar competitivo do clube."
            );
        }

        int goalContributions = goals + assists;

        // 1. UNREALISTIC (fora da realidade de uma folha ~R$ 2M/mês na Série B)
        if (matchesStarted >= 8 || totalMinutes >= 650) {
            return new Classification(
                    MarketRealism.UNREALISTIC,
                    "Perfil elite Série A — titular ou rotação frequente em clube da 1ª divisão (" + matchesStarted + " titularidades, " + totalMinutes + " min)."
            );
        }
        if (goalContributions >= 4) {
            return new Classification(
                    MarketRealism.UNREALISTIC,
                    "Perfil elite Série A — protagonista ofensivo em clube da 1ª divisão (" + goals + "G/" + assists + "A)."
            );
        }
        if (avgRating != null && avgRating >= 7.00 && totalMinutes >= 300) {
            return new Classification(
                    MarketRealism.UNREALISTIC,
                    String.format(
                            PT_BR,
                            "Perfil elite Série A — alto rendimento em clube da 1ª divisão (nota %.2f em %d min).",
                            avgRating,
                            totalMinutes
                    )
            );
        }
        if (eliteClub && age != null && age >= 23 && (matchesStarted >= 3 || totalMinutes >= 250)) {
            return new Classification(
                    MarketRealism.UNREALISTIC,
                    "Perfil elite Série A — ativo consolidado em clube de ponta (" + clubName + ", " + age + " anos, " + totalMinutes + " min)."
            );
        }

        // 2. STRETCH (negociação complexa para folha ~R$ 2M/mês)
        if (eliteClub && age != null && age >= 23) {
            return new Classification(
                    MarketRealism.STRETCH,
                    "Negociação complexa: atleta de " + age + " anos com vínculo em clube de ponta da Série A (" + clubName + ")."
            );
        }
        if (matchesStarted >= 5 || totalMinutes > 450) {
            return new Classification(
                    MarketRealism.STRETCH,
                    "Negociação complexa: rotação ativa na Série A (" + matchesStarted + " titularidades, " + totalMinutes + " min)."
            );
        }
        if (avgRating != null && avgRating >= 6.90 && totalMinutes >= 350) {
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

        // 3. REALISTIC (alvos viáveis de empréstimo para folha ~R$ 2M/mês)
        if (eliteClub && age != null && age <= 22 && matchesStarted <= 2 && totalMinutes <= 300 && goalContributions <= 1) {
            return new Classification(
                    MarketRealism.REALISTIC,
                    "Empréstimo viável Sub-22 de clube da Série A (" + matchesStarted + " titularidades, " + totalMinutes + " min — buscando rodagem)."
            );
        }
        if (!eliteClub && matchesStarted <= 4 && totalMinutes <= 450 && goalContributions <= 2) {
            return new Classification(
                    MarketRealism.REALISTIC,
                    "Empréstimo/oportunidade viável da Série A (" + clubName + ", " + matchesStarted + " titularidades, " + totalMinutes + " min)."
            );
        }

        return new Classification(
                MarketRealism.STRETCH,
                "Negociação complexa na Série A (" + clubName + ") — validar divisão salarial em empréstimo."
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
