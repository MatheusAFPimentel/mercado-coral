-- V39: Verdade temporal explícita em player_season_summaries (separa temporada do vínculo 2027 do ano/competição real das estatísticas)
ALTER TABLE player_season_summaries ADD COLUMN IF NOT EXISTS stats_season_year INTEGER;
ALTER TABLE player_season_summaries ADD COLUMN IF NOT EXISTS stats_competition_name VARCHAR(120);

-- Jogadores do Santa Cruz cujas estatísticas da V10 pertencem a 2025 (sem jogos registrados em 2026 com minutos)
UPDATE player_season_summaries
SET stats_season_year = 2025, stats_competition_name = 'Pernambucano'
WHERE club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta')
  AND player_id IN (SELECT id FROM players WHERE external_id IN ('sta-2027-william-alves', 'sta-2027-vini-hora'));

UPDATE player_season_summaries
SET stats_season_year = 2025, stats_competition_name = 'J2 League'
WHERE club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta')
  AND player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-ricardo-graca');

UPDATE player_season_summaries
SET stats_season_year = 2025, stats_competition_name = 'Série C'
WHERE club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta')
  AND player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-thiago-ennes');

UPDATE player_season_summaries
SET stats_season_year = 2025, stats_competition_name = 'Süper Lig'
WHERE club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta')
  AND player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-guilherme-sitya');

UPDATE player_season_summaries
SET stats_season_year = 2025, stats_competition_name = 'Carioca'
WHERE club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta')
  AND player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-fernandinho');

UPDATE player_season_summaries
SET stats_season_year = 2025, stats_competition_name = 'Série B'
WHERE club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta')
  AND player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-everaldo');

UPDATE player_season_summaries
SET stats_season_year = 2025, stats_competition_name = 'Paulista A1'
WHERE club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta')
  AND player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-renato');

UPDATE player_season_summaries
SET stats_season_year = 2025, stats_competition_name = 'First League (Bulgária)'
WHERE club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta')
  AND player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-andre-bava');

-- Gabriel Mesquita: 2026 foi Copa do Brasil (4J/270'), e 2025 teve 31J totais
UPDATE player_season_summaries
SET stats_season_year = 2026,
    stats_competition_name = 'Copa do Brasil',
    prev_season_matches = 31
WHERE club_id = (SELECT id FROM clubs WHERE external_id = 'club-sta')
  AND player_id = (SELECT id FROM players WHERE external_id = 'sta-2027-gabriel-mesquita');

-- Demais registros (Santa Cruz com stats reais de 2026 e mercado)
UPDATE player_season_summaries pss
SET stats_season_year = (
        SELECT CASE WHEN s.season_year = 2027 THEN 2026 ELSE s.season_year END
        FROM seasons s WHERE s.id = pss.season_id
    ),
    stats_competition_name = (
        SELECT c.name
        FROM seasons s JOIN competitions c ON c.id = s.competition_id
        WHERE s.id = pss.season_id
    )
WHERE stats_season_year IS NULL;
