package com.scoutcoral.domain;

public enum ScoutingProfile {
    BALANCED("Equilibrado", 19.0, 41.0, 15.0, 15.0, 10.0),
    WIN_NOW("Titular Imediato", 22.5, 48.75, 3.75, 15.0, 10.0),
    VALUE_MARKET("Oportunidade / Pré-Contrato", 25.0, 20.0, 10.0, 30.0, 15.0),
    YOUTH_UPSIDE("Revenda / Juventude", 16.0, 36.0, 28.0, 10.0, 10.0);

    private final String labelPt;
    private final double minutesWeight;
    private final double productionWeight;
    private final double ageWeight;
    private final double availabilityWeight;
    private final double budgetWeight;

    ScoutingProfile(
            String labelPt,
            double minutesWeight,
            double productionWeight,
            double ageWeight,
            double availabilityWeight,
            double budgetWeight
    ) {
        this.labelPt = labelPt;
        this.minutesWeight = minutesWeight;
        this.productionWeight = productionWeight;
        this.ageWeight = ageWeight;
        this.availabilityWeight = availabilityWeight;
        this.budgetWeight = budgetWeight;
    }

    public String getLabelPt() {
        return labelPt;
    }

    public double getMinutesWeight() {
        return minutesWeight;
    }

    public double getProductionWeight() {
        return productionWeight;
    }

    public double getAgeWeight() {
        return ageWeight;
    }

    public double getAvailabilityWeight() {
        return availabilityWeight;
    }

    public double getBudgetWeight() {
        return budgetWeight;
    }
}
