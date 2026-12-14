package com.scoutcoral.dto;

public record ClubSummaryDto(
        Long id,
        String externalId,
        String name,
        String shortName,
        String state,
        Integer budgetTier
) {}
