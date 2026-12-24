-- Sprint 17.6: Sign in with Google (Google Identity Services ID token).
-- Google accounts have no local password; password_hash becomes optional.
-- Compatible with PostgreSQL 16 and H2 (MODE=PostgreSQL).

ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE users
    ADD COLUMN auth_provider VARCHAR(20) NOT NULL DEFAULT 'LOCAL'
        CHECK (auth_provider IN ('LOCAL', 'GOOGLE'));

ALTER TABLE users
    ADD COLUMN google_sub VARCHAR(64);

CREATE UNIQUE INDEX ux_users_google_sub ON users(google_sub);
