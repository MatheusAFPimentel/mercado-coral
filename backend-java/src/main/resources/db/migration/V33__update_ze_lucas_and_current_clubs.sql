-- Atualiza o clube atual de Zé Lucas (Sport Recife -> Cruzeiro, jul/2026)
-- Compatível com PostgreSQL 16 e H2 (PostgreSQL mode).

UPDATE player_season_summaries
SET club_id = (SELECT id FROM clubs WHERE external_id = 'apifb-club-135'),
    season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026)
WHERE player_id = (SELECT id FROM players WHERE external_id = 'apifb-player-504950')
  AND club_id = (SELECT id FROM clubs WHERE external_id = 'apifb-club-123')
  AND NOT EXISTS (
      SELECT 1 FROM player_season_summaries dup
      WHERE dup.player_id = player_season_summaries.player_id
        AND dup.club_id = (SELECT id FROM clubs WHERE external_id = 'apifb-club-135')
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026)
  );

UPDATE player_stints
SET club_id = (SELECT id FROM clubs WHERE external_id = 'apifb-club-135'),
    season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026),
    contract_until = DATE '2031-06-30',
    last_transfer_date = DATE '2026-07-15',
    last_transfer_club = 'Cruzeiro',
    last_transfer_note = 'Transferido do Sport para o Cruzeiro em jul/2026 (contrato até jun/2031)'
WHERE player_id = (SELECT id FROM players WHERE external_id = 'apifb-player-504950')
  AND club_id = (SELECT id FROM clubs WHERE external_id = 'apifb-club-123')
  AND NOT EXISTS (
      SELECT 1 FROM player_stints dup
      WHERE dup.player_id = player_stints.player_id
        AND dup.club_id = (SELECT id FROM clubs WHERE external_id = 'apifb-club-135')
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026)
  );
