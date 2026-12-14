package com.scoutcoral.domain;

public enum AvailabilityStatus {
    ACTIVE("Contrato vigente", 5.0),
    LOAN("Disponível p/ empréstimo", 10.0),
    EXPIRING("Fim de contrato", 13.0),
    FREE_AGENT("Livre no mercado", 15.0);

    private final String labelPt;
    private final double fitPoints;

    AvailabilityStatus(String labelPt, double fitPoints) {
        this.labelPt = labelPt;
        this.fitPoints = fitPoints;
    }

    public String getLabelPt() {
        return labelPt;
    }

    public double getFitPoints() {
        return fitPoints;
    }
}
