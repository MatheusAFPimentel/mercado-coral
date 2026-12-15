package com.scoutcoral.domain;

public enum SquadRoleTag {
    STARTER("Chega para ser Titular"),
    CONTENDER("Disputa Posição"),
    DEPTH("Aposta / Composição");

    private final String labelPt;

    SquadRoleTag(String labelPt) {
        this.labelPt = labelPt;
    }

    public String getLabelPt() {
        return labelPt;
    }
}
