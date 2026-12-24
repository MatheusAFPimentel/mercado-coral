package com.scoutcoral.dto;

public record CareerSeasonDto(
        int seasonYear,
        String clubName,
        String competitionName,
        int matchesPlayed,
        int totalMinutes,
        int goals,
        int assists,
        Double avgRating
) {}
