package com.scoutcoral.dto;

public record UserProfileDto(
        Long id,
        String name,
        String email,
        String role
) {}
