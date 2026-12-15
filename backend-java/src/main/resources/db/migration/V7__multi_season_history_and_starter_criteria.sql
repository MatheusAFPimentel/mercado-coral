-- Multi-season history (2025) for accurate starter evaluation in SquadAnalysisService.
-- 100% compatible with PostgreSQL 16 and H2 (PostgreSQL mode).

ALTER TABLE player_season_summaries ADD COLUMN prev_season_year INT;
ALTER TABLE player_season_summaries ADD COLUMN prev_season_matches INT;
ALTER TABLE player_season_summaries ADD COLUMN prev_season_minutes INT;

-- Official 2025 totals from API-Football v3 (professional competitions only; U17/U20/None excluded)
-- Matheus Albino (API-Football #9264): Serie B (36J/3307m) + Alagoano (10J/900m) + Copa do Nordeste (6J/499m) + Copa do Brasil (3J/366m)
UPDATE player_season_summaries
SET prev_season_year = 2025,
    prev_season_matches = 55,
    prev_season_minutes = 5072
WHERE player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-matheus-albino')
  AND club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta');

-- Ricardo Silva (API-Football #64000): Serie B (29J/2582m) + Mineiro (11J/990m) + Copa do Brasil (1J/90m)
UPDATE player_season_summaries
SET prev_season_year = 2025,
    prev_season_matches = 41,
    prev_season_minutes = 3662
WHERE player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-ricardo-silva')
  AND club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta');

-- Igor Inocencio (API-Football #195578): Goiano (12J/697m) + Serie B (6J/198m) + Copa Verde (1J/90m) + Copa do Brasil (2J/10m)
UPDATE player_season_summaries
SET prev_season_year = 2025,
    prev_season_matches = 21,
    prev_season_minutes = 995
WHERE player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-igor-inocencio')
  AND club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta');

-- Savio (API-Football #9828): Serie B (20J/1620m) + Copa Verde (1J/69m)
UPDATE player_season_summaries
SET prev_season_year = 2025,
    prev_season_matches = 21,
    prev_season_minutes = 1689
WHERE player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-savio')
  AND club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta');

-- Kauan Lindes (API-Football #455093): Serie B (8J/277m) + Carioca (3J/208m) + FIFA Club World Cup (3J/208m) + Copa do Brasil (1J/56m) + Serie A (1J/30m)
UPDATE player_season_summaries
SET prev_season_year = 2025,
    prev_season_matches = 16,
    prev_season_minutes = 779
WHERE player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-kauan-lindes')
  AND club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta');

-- Helio Borges (API-Football #159476): Pernambucano (10J/325m) + Copa do Nordeste (5J/227m) + Serie C (4J/182m) + Copa do Brasil (2J/17m)
UPDATE player_season_summaries
SET prev_season_year = 2025,
    prev_season_matches = 21,
    prev_season_minutes = 751
WHERE player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-helio-borges')
  AND club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta');

-- Anselmo Ramon (API-Football #9756): Serie B (35J/2894m) + Alagoano (9J/770m) + Copa do Nordeste (6J/509m)
UPDATE player_season_summaries
SET prev_season_year = 2025,
    prev_season_matches = 50,
    prev_season_minutes = 4173
WHERE player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-anselmo-ramon')
  AND club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta');
