-- Sanitize anomalous API-Football season ratings (< 5.00), which occur when unrated matches are averaged as 0.
-- 100% compatible with PostgreSQL 16 and H2 (PostgreSQL mode).

UPDATE player_season_summaries
SET avg_rating = NULL
WHERE avg_rating IS NOT NULL AND avg_rating < 5.00;

UPDATE player_career_seasons
SET avg_rating = NULL
WHERE avg_rating IS NOT NULL AND avg_rating < 5.00;
