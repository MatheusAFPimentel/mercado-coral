-- Sanitize incoherent matches_played vs total_minutes (e.g., 0J/1483m or 1J/1088m)
-- and matches_started > matches_played across player_season_summaries and player_career_seasons.
-- 100% compatible with PostgreSQL 16 and H2 (PostgreSQL mode).

UPDATE player_season_summaries
SET matches_played = CAST(CEIL(total_minutes / 90.0) AS INT)
WHERE total_minutes > 0
  AND (matches_played = 0 OR total_minutes > matches_played * 130);

UPDATE player_season_summaries
SET matches_started = matches_played
WHERE matches_started > matches_played;

UPDATE player_career_seasons
SET matches_played = CAST(CEIL(total_minutes / 90.0) AS INT)
WHERE total_minutes > 0
  AND (matches_played = 0 OR total_minutes > matches_played * 130);
