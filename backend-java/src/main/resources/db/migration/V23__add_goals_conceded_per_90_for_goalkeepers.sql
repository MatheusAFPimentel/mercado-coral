-- Add goals_conceded_per_90 for goalkeepers and backfill official 2026 API-Football v3 data for Santa Cruz GKs.
-- 100% compatible with PostgreSQL 16 and H2 (PostgreSQL mode).

ALTER TABLE player_season_summaries ADD COLUMN goals_conceded_per_90 NUMERIC(5,2);

-- Matheus Albino (API-Football #9264): Serie B 2026 — 10 goals conceded in 628 minutes = 1.43 / 90
UPDATE player_season_summaries
SET goals_conceded_per_90 = 1.43
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'sta-2027-matheus-albino')
  AND club_id IN (SELECT id FROM clubs WHERE external_id = 'club-sta');

-- Gabriel Mesquita (API-Football #10110): Copa do Brasil 2026 — 6 goals conceded in 270 minutes = 2.00 / 90
UPDATE player_season_summaries
SET goals_conceded_per_90 = 2.00
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'sta-2027-gabriel-mesquita')
  AND club_id IN (SELECT id FROM clubs WHERE external_id = 'club-sta');
