-- Move Joao Vitor (ex-Londrina, API-Football #237669) into Santa Cruz FC 2027 squad as encaminhado (VOL / MEI)
-- and backfill his 2022-2026 career history.
-- 100% compatible with PostgreSQL 16 and H2 (PostgreSQL mode).

UPDATE players
SET primary_position = 'VOL',
    secondary_position = 'MEI',
    data_confidence = 'NEWS_RUMOR',
    data_source = 'Imprensa esportiva',
    source_note = 'Imprensa esportiva (encaminhado ex-Londrina — dez/2026)'
WHERE external_id = 'apifb-player-237669';

UPDATE player_stints
SET club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta'),
    season_id = (SELECT s.id FROM seasons s JOIN competitions c ON s.competition_id = c.id WHERE c.external_id = 'comp-sb' AND s.season_year = 2027),
    data_confidence = 'NEWS_RUMOR',
    data_source = 'Imprensa esportiva',
    source_note = 'Imprensa esportiva (encaminhado ex-Londrina — dez/2026)'
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'apifb-player-237669');

UPDATE player_season_summaries
SET club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta'),
    season_id = (SELECT s.id FROM seasons s JOIN competitions c ON s.competition_id = c.id WHERE c.external_id = 'comp-sb' AND s.season_year = 2027),
    prev_season_year = 2025,
    prev_season_matches = 49,
    prev_season_minutes = 3878
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'apifb-player-237669');

-- 5-season career history (2022-2026) from API-Football v3
INSERT INTO player_career_seasons (player_id, season_year, club_name, competition_name, matches_played, total_minutes, goals, assists, avg_rating, data_source)
SELECT p.id, 2026, 'Londrina', 'Serie B', 26, 2042, 5, 5, 7.07, 'API-Football v3'
FROM players p WHERE p.external_id = 'apifb-player-237669'
  AND NOT EXISTS (SELECT 1 FROM player_career_seasons pcs WHERE pcs.player_id = p.id AND pcs.season_year = 2026);

INSERT INTO player_career_seasons (player_id, season_year, club_name, competition_name, matches_played, total_minutes, goals, assists, avg_rating, data_source)
SELECT p.id, 2025, 'Avai', 'Serie B', 49, 3878, 5, 2, 7.13, 'API-Football v3'
FROM players p WHERE p.external_id = 'apifb-player-237669'
  AND NOT EXISTS (SELECT 1 FROM player_career_seasons pcs WHERE pcs.player_id = p.id AND pcs.season_year = 2025);

INSERT INTO player_career_seasons (player_id, season_year, club_name, competition_name, matches_played, total_minutes, goals, assists, avg_rating, data_source)
SELECT p.id, 2024, 'Vila Nova', 'Serie B', 42, 2514, 1, 1, 6.80, 'API-Football v3'
FROM players p WHERE p.external_id = 'apifb-player-237669'
  AND NOT EXISTS (SELECT 1 FROM player_career_seasons pcs WHERE pcs.player_id = p.id AND pcs.season_year = 2024);

INSERT INTO player_career_seasons (player_id, season_year, club_name, competition_name, matches_played, total_minutes, goals, assists, avg_rating, data_source)
SELECT p.id, 2023, 'CEOV Operário', 'Serie D', 25, 1909, 1, 0, NULL, 'API-Football v3'
FROM players p WHERE p.external_id = 'apifb-player-237669'
  AND NOT EXISTS (SELECT 1 FROM player_career_seasons pcs WHERE pcs.player_id = p.id AND pcs.season_year = 2023);

INSERT INTO player_career_seasons (player_id, season_year, club_name, competition_name, matches_played, total_minutes, goals, assists, avg_rating, data_source)
SELECT p.id, 2022, 'Primavera SP', 'Paulista - A2', 25, 2206, 0, 0, NULL, 'API-Football v3'
FROM players p WHERE p.external_id = 'apifb-player-237669'
  AND NOT EXISTS (SELECT 1 FROM player_career_seasons pcs WHERE pcs.player_id = p.id AND pcs.season_year = 2022);
