package com.scoutcoral.security;

public record AuthenticatedUser(
        Long id,
        String name,
        String email,
        String role
) {}
