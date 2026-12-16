package com.scoutcoral.dto;

public record TacticalArchetypeDto(
        String primaryLabel,
        int primaryScore,
        String secondaryLabel,
        int secondaryScore,
        String summary
) {}
