package com.scoutcoral.domain;

public enum Position {
    GOL("Goleiro"),
    ZAG("Zagueiro"),
    LAT("Lateral"),
    VOL("Volante"),
    MEI("Meia"),
    PON("Ponta"),
    ATA("Atacante");

    private final String labelPt;

    Position(String labelPt) {
        this.labelPt = labelPt;
    }

    public String getLabelPt() {
        return labelPt;
    }
}
