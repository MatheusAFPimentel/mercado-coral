-- Sincroniza clubes da Série C para o cenário 2027 (compatível com PostgreSQL 16 e H2).
-- Remove registros antigos da Série C (2025) para:
--   1) Clubes que disputam a Série B 2027 (já presentes na Série B): Náutico, São Bernardo, Ferroviária, Inter de Limeira, Maringá
--   2) Clubes rebaixados para a Série D (2025/2026): ABC, Tombense, Confiança, AO Itabaiana
-- Mantém CSA e Retrô (que retornaram à Série C 2027 via acesso na Série D 2026).

DELETE FROM player_stints
WHERE club_id IN (
    SELECT id FROM clubs
    WHERE LOWER(name) IN (
        'nautico recife',
        'são bernardo',
        'sao bernardo',
        'ferroviária',
        'ferroviaria',
        'inter de limeira',
        'maringá',
        'maringa',
        'abc',
        'tombense',
        'confiança',
        'confianca',
        'ao itabaiana',
        'itabaiana'
    )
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
    WHERE LOWER(name) IN (
        'nautico recife',
        'são bernardo',
        'sao bernardo',
        'ferroviária',
        'ferroviaria',
        'inter de limeira',
        'maringá',
        'maringa',
        'abc',
        'tombense',
        'confiança',
        'confianca',
        'ao itabaiana',
        'itabaiana'
    )
)
AND season_id = (
    SELECT s.id
    FROM seasons s
    JOIN competitions c ON c.id = s.competition_id
    WHERE c.external_id = 'apifb-league-75'
      AND s.season_year = 2025
);
