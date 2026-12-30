-- Remove CSA e Retrô da listagem da Série C (apifb-league-75 / 2025),
-- pois ambos disputaram a Série D 2026 e não conquistaram acesso à Série C 2027.

DELETE FROM player_stints
WHERE club_id IN (
    SELECT id FROM clubs
    WHERE LOWER(name) IN ('csa', 'retrô', 'retro')
)
AND season_id = (
    SELECT s.id
    FROM seasons s
    JOIN competitions c ON c.id = s.competition_id
    WHERE c.external_id = 'apifb-league-75'
      AND s.season_year = 2025
);

DELETE FROM player_season_summaries
WHERE club_id IN (
    SELECT id FROM clubs
    WHERE LOWER(name) IN ('csa', 'retrô', 'retro')
)
AND season_id = (
    SELECT s.id
    FROM seasons s
    JOIN competitions c ON c.id = s.competition_id
    WHERE c.external_id = 'apifb-league-75'
      AND s.season_year = 2025
);
