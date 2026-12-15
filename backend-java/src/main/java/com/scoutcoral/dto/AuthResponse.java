package com.scoutcoral.dto;

public record AuthResponse(
        String token,
        long expiresInSeconds,
        UserProfileDto user
) {}
