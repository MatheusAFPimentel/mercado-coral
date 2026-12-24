-- SPEC-024: Real squad versatility (secondary_position) for Santa Cruz FC without inventing statistics.
-- Standard ANSI SQL compatible with both H2 (PostgreSQL mode) and PostgreSQL 16 (no UPDATE ... FROM).

UPDATE players
SET secondary_position = 'LAT'
WHERE external_id = 'sta-2027-ricardo-graca'
  AND id IN (
      SELECT ps.player_id
      FROM player_stints ps
      JOIN clubs c ON c.id = ps.club_id
      WHERE c.external_id = 'club-sta'
  );
