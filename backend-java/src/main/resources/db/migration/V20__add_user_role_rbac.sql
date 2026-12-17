-- SPEC-020 (VULN-01): Add role column to users table for RBAC enforcement on club_needs.
-- Compatible with PostgreSQL 16 and H2 (MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE).

ALTER TABLE users
    ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'USER'
        CHECK (role IN ('USER', 'ADMIN'));
