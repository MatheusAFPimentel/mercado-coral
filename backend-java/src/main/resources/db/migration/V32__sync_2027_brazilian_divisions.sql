-- Sincroniza divisões brasileiras reais para o cenário 2027 (compatível com PostgreSQL 16 e H2 PostgreSQL-mode).
-- Baseado no desfecho oficial das Séries A, B e C de 2026:
--   Rebaixados A -> B (2027): Botafogo, Internacional, Remo, Chapecoense-sc
--   Promovidos B -> A (2027): Novorizontino, Juventude, Vila Nova, Fortaleza EC
--   Rebaixados B -> C (2027): America Mineiro, Avai, Londrina, Ponte Preta
--   Promovido  C -> B (2027): Maringá (Santa Cruz já é o clube-alvo)

-- 1) Rebaixados Série A 2026 -> Série B 2027
DELETE FROM player_stints
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-120', 'apifb-club-119', 'apifb-club-1198', 'apifb-club-132'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026)
  AND EXISTS (
      SELECT 1 FROM player_stints dup
      WHERE dup.player_id = player_stints.player_id
        AND dup.club_id = player_stints.club_id
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
  );

DELETE FROM player_season_summaries
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-120', 'apifb-club-119', 'apifb-club-1198', 'apifb-club-132'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026)
  AND EXISTS (
      SELECT 1 FROM player_season_summaries dup
      WHERE dup.player_id = player_season_summaries.player_id
        AND dup.club_id = player_season_summaries.club_id
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
  );

UPDATE player_stints
SET season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-120', 'apifb-club-119', 'apifb-club-1198', 'apifb-club-132'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026);

UPDATE player_season_summaries
SET season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-120', 'apifb-club-119', 'apifb-club-1198', 'apifb-club-132'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026);

UPDATE clubs SET budget_tier = 3 WHERE external_id IN ('apifb-club-120', 'apifb-club-119');
UPDATE clubs SET budget_tier = 2 WHERE external_id IN ('apifb-club-1198', 'apifb-club-132');

-- 2) Promovidos Série B 2026 -> Série A 2027
DELETE FROM player_stints
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-7834', 'apifb-club-152', 'apifb-club-142', 'apifb-club-154'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
  AND EXISTS (
      SELECT 1 FROM player_stints dup
      WHERE dup.player_id = player_stints.player_id
        AND dup.club_id = player_stints.club_id
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026)
  );

DELETE FROM player_season_summaries
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-7834', 'apifb-club-152', 'apifb-club-142', 'apifb-club-154'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
  AND EXISTS (
      SELECT 1 FROM player_season_summaries dup
      WHERE dup.player_id = player_season_summaries.player_id
        AND dup.club_id = player_season_summaries.club_id
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026)
  );

UPDATE player_stints
SET season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026)
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-7834', 'apifb-club-152', 'apifb-club-142', 'apifb-club-154'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026);

UPDATE player_season_summaries
SET season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-71' AND s.season_year = 2026)
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-7834', 'apifb-club-152', 'apifb-club-142', 'apifb-club-154'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026);

UPDATE clubs SET budget_tier = 3 WHERE external_id IN ('apifb-club-7834', 'apifb-club-152', 'apifb-club-142', 'apifb-club-154');

-- 3) Rebaixados Série B 2026 -> Série C 2027
DELETE FROM player_stints
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-125', 'apifb-club-145', 'apifb-club-148', 'apifb-club-139'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
  AND EXISTS (
      SELECT 1 FROM player_stints dup
      WHERE dup.player_id = player_stints.player_id
        AND dup.club_id = player_stints.club_id
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-75' AND s.season_year = 2025)
  );

DELETE FROM player_season_summaries
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-125', 'apifb-club-145', 'apifb-club-148', 'apifb-club-139'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
  AND EXISTS (
      SELECT 1 FROM player_season_summaries dup
      WHERE dup.player_id = player_season_summaries.player_id
        AND dup.club_id = player_season_summaries.club_id
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-75' AND s.season_year = 2025)
  );

UPDATE player_stints
SET season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-75' AND s.season_year = 2025)
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-125', 'apifb-club-145', 'apifb-club-148', 'apifb-club-139'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026);

UPDATE player_season_summaries
SET season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-75' AND s.season_year = 2025)
WHERE club_id IN (SELECT id FROM clubs WHERE external_id IN ('apifb-club-125', 'apifb-club-145', 'apifb-club-148', 'apifb-club-139'))
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026);

UPDATE clubs SET budget_tier = 1 WHERE external_id IN ('apifb-club-125', 'apifb-club-145', 'apifb-club-148', 'apifb-club-139');

-- 4) Promovido Série C 2026 -> Série B 2027 (Maringá)
DELETE FROM player_stints
WHERE club_id IN (SELECT id FROM clubs WHERE external_id = 'apifb-club-7833')
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-75' AND s.season_year = 2025)
  AND EXISTS (
      SELECT 1 FROM player_stints dup
      WHERE dup.player_id = player_stints.player_id
        AND dup.club_id = player_stints.club_id
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
  );

DELETE FROM player_season_summaries
WHERE club_id IN (SELECT id FROM clubs WHERE external_id = 'apifb-club-7833')
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-75' AND s.season_year = 2025)
  AND EXISTS (
      SELECT 1 FROM player_season_summaries dup
      WHERE dup.player_id = player_season_summaries.player_id
        AND dup.club_id = player_season_summaries.club_id
        AND dup.season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
  );

UPDATE player_stints
SET season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
WHERE club_id IN (SELECT id FROM clubs WHERE external_id = 'apifb-club-7833')
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-75' AND s.season_year = 2025);

UPDATE player_season_summaries
SET season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-72' AND s.season_year = 2026)
WHERE club_id IN (SELECT id FROM clubs WHERE external_id = 'apifb-club-7833')
  AND season_id = (SELECT s.id FROM seasons s JOIN competitions c ON c.id = s.competition_id WHERE c.external_id = 'apifb-league-75' AND s.season_year = 2025);

UPDATE clubs SET budget_tier = 2 WHERE external_id = 'apifb-club-7833';
