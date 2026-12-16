package com.scoutcoral.domain;

public enum OpportunityTier {
    SERIE_A_LOAN(1, 2026, "Sem espaço na Série A", "Série A · Temporada 2026"),
    SERIE_C_STANDOUT(3, 2025, "Destaques da Série C", "Série C · Temporada 2025");

    private final int tierLevel;
    private final int seasonYear;
    private final String tierLabel;
    private final String seasonLabel;

    OpportunityTier(int tierLevel, int seasonYear, String tierLabel, String seasonLabel) {
        this.tierLevel = tierLevel;
        this.seasonYear = seasonYear;
        this.tierLabel = tierLabel;
        this.seasonLabel = seasonLabel;
    }

    public int getTierLevel() {
        return tierLevel;
    }

    public int getSeasonYear() {
        return seasonYear;
    }

    public String getTierLabel() {
        return tierLabel;
    }

    public String getSeasonLabel() {
        return seasonLabel;
    }
}
