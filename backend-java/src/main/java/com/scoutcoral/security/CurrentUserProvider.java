package com.scoutcoral.security;

/**
 * Abstraction over the current authenticated user's authorities to decouple
 * domain services from static Spring Security context lookups.
 */
public interface CurrentUserProvider {

    /**
     * Returns whether the current authenticated principal holds the given role/authority.
     */
    boolean hasRole(String role);
}
