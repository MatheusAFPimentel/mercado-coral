-- SPEC-015: Recent transfers (/transfers API-Football v3 + Imprensa Dez/2026)
-- and 6 Santa Cruz FC U-20 youth players promoted to the 2027 senior squad (BID Dez/2026).
-- Idempotent migration compatible with PostgreSQL 16 and H2 (PostgreSQL mode).

-- 1. Schema evolution
ALTER TABLE player_stints ADD COLUMN last_transfer_date DATE;
ALTER TABLE player_stints ADD COLUMN last_transfer_club VARCHAR(120);
ALTER TABLE player_stints ADD COLUMN last_transfer_note VARCHAR(255);

ALTER TABLE players ADD COLUMN is_youth_promoted BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Feature 1A — Real recent transfers from API-Football v3 (/transfers?team={id}, date >= 2026-09-16, excluding Return from loan / End of career)
UPDATE player_stints
SET last_transfer_date = '2026-10-26',
    last_transfer_club = 'Marcílio Dias',
    last_transfer_note = 'API-Football v3 /transfers (Transfer)'
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'apifb-player-599015');

UPDATE player_stints
SET last_transfer_date = '2026-10-04',
    last_transfer_club = 'Vilanova',
    last_transfer_note = 'API-Football v3 /transfers'
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'apifb-player-9394');

UPDATE player_stints
SET last_transfer_date = '2026-09-30',
    last_transfer_club = 'Ho Chi Minh',
    last_transfer_note = 'API-Football v3 /transfers (Free agent)'
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'apifb-player-9535');

UPDATE player_stints
SET last_transfer_date = '2026-09-27',
    last_transfer_club = 'Juventus',
    last_transfer_note = 'API-Football v3 /transfers (Free agent)'
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'apifb-player-912');

UPDATE player_stints
SET last_transfer_date = '2026-09-25',
    last_transfer_club = 'Sitra',
    last_transfer_note = 'API-Football v3 /transfers (Transfer)'
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'apifb-player-9297');

UPDATE player_stints
SET last_transfer_date = '2026-09-24',
    last_transfer_club = 'Sharjah FC',
    last_transfer_note = 'API-Football v3 /transfers (Transfer)'
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'apifb-player-414394');

UPDATE player_stints
SET last_transfer_date = '2026-09-23',
    last_transfer_club = 'Ponte Preta',
    last_transfer_note = 'API-Football v3 /transfers (Free agent)'
WHERE player_id IN (SELECT id FROM players WHERE external_id = 'apifb-player-379014');

-- 3. Feature 1B — Confirmed December 2026 press signings (Chapecoense)
UPDATE player_stints
SET last_transfer_date = '2026-12-14',
    last_transfer_club = 'Chapecoense',
    last_transfer_note = 'Imprensa Dez/2026 — pré-contrato/anúncio confirmado'
WHERE player_id IN (
    SELECT id FROM players
    WHERE external_id IN ('apifb-player-9840', 'apifb-player-10404', 'apifb-player-9313', 'apifb-player-363319')
       OR LOWER(name) IN ('zé ricardo', 'guilherme parede', 'reginaldo lopes', 'nathan camargo')
);

-- 4. Feature 2 — 6 Santa Cruz FC U-20 youth players promoted to 2027 senior squad (BID Dez/2026)
-- Zero invented birth dates, contracts, salary tiers, or professional statistics.
INSERT INTO players (
    external_id, name, birth_date, nationality, primary_position, secondary_position,
    preferred_foot, height_cm, photo_url, data_confidence, data_source, source_note, is_youth_promoted
)
SELECT
    'scfc-youth-sansao', 'Sansão', NULL, 'Brasil', 'ATA', NULL,
    NULL, NULL, NULL, 'NEWS_RUMOR', 'Diário de Pernambuco / LeiaJá (BID Dez/2026)',
    'Promovido da Base Sub-20 ao profissional (BID Dez/2026 · 19 anos · 7G/4A em 23J no Sub-20 2026)', TRUE
WHERE NOT EXISTS (SELECT 1 FROM players WHERE external_id = 'scfc-youth-sansao');

INSERT INTO players (
    external_id, name, birth_date, nationality, primary_position, secondary_position,
    preferred_foot, height_cm, photo_url, data_confidence, data_source, source_note, is_youth_promoted
)
SELECT
    'scfc-youth-luciano-bico', 'Luciano Bico', NULL, 'Brasil', 'ZAG', NULL,
    NULL, NULL, NULL, 'NEWS_RUMOR', 'Diário de Pernambuco / LeiaJá (BID Dez/2026)',
    'Promovido da Base Sub-20 ao profissional (BID Dez/2026 · 20 anos)', TRUE
WHERE NOT EXISTS (SELECT 1 FROM players WHERE external_id = 'scfc-youth-luciano-bico');

INSERT INTO players (
    external_id, name, birth_date, nationality, primary_position, secondary_position,
    preferred_foot, height_cm, photo_url, data_confidence, data_source, source_note, is_youth_promoted
)
SELECT
    'scfc-youth-vitor', 'Vitor', NULL, 'Brasil', 'LAT', NULL,
    NULL, NULL, NULL, 'NEWS_RUMOR', 'Diário de Pernambuco / LeiaJá (BID Dez/2026)',
    'Promovido da Base Sub-20 ao profissional — Lateral-direito (BID Dez/2026)', TRUE
WHERE NOT EXISTS (SELECT 1 FROM players WHERE external_id = 'scfc-youth-vitor');

INSERT INTO players (
    external_id, name, birth_date, nationality, primary_position, secondary_position,
    preferred_foot, height_cm, photo_url, data_confidence, data_source, source_note, is_youth_promoted
)
SELECT
    'scfc-youth-lucas-tocha', 'Lucas Tocha', NULL, 'Brasil', 'LAT', NULL,
    NULL, NULL, NULL, 'NEWS_RUMOR', 'Diário de Pernambuco / LeiaJá (BID Dez/2026)',
    'Promovido da Base Sub-20 ao profissional — Lateral-esquerdo (BID Dez/2026 · 20 anos)', TRUE
WHERE NOT EXISTS (SELECT 1 FROM players WHERE external_id = 'scfc-youth-lucas-tocha');

INSERT INTO players (
    external_id, name, birth_date, nationality, primary_position, secondary_position,
    preferred_foot, height_cm, photo_url, data_confidence, data_source, source_note, is_youth_promoted
)
SELECT
    'scfc-youth-jhonata-brow', 'Jhonata Brow', NULL, 'Brasil', 'VOL', NULL,
    NULL, NULL, NULL, 'NEWS_RUMOR', 'Diário de Pernambuco / LeiaJá (BID Dez/2026)',
    'Promovido da Base Sub-20 ao profissional (BID Dez/2026 · 19 anos)', TRUE
WHERE NOT EXISTS (SELECT 1 FROM players WHERE external_id = 'scfc-youth-jhonata-brow');

INSERT INTO players (
    external_id, name, birth_date, nationality, primary_position, secondary_position,
    preferred_foot, height_cm, photo_url, data_confidence, data_source, source_note, is_youth_promoted
)
SELECT
    'scfc-youth-guilherme-barthel', 'Guilherme Barthel', NULL, 'Brasil', 'MEI', NULL,
    NULL, NULL, NULL, 'NEWS_RUMOR', 'Diário de Pernambuco / LeiaJá (BID Dez/2026)',
    'Promovido da Base Sub-20 ao profissional (BID Dez/2026 · 20 anos)', TRUE
WHERE NOT EXISTS (SELECT 1 FROM players WHERE external_id = 'scfc-youth-guilherme-barthel');

-- 5. Register 2027 Santa Cruz FC stints for the 6 promoted U-20 players (no invented stats)
INSERT INTO player_stints (
    player_id, club_id, season_id, shirt_number, contract_until, availability_status,
    salary_tier_estimate, data_confidence, data_source, source_note
)
SELECT
    p.id, c.id, s.id, NULL, NULL, 'ACTIVE', NULL, p.data_confidence, p.data_source, p.source_note
FROM players p
JOIN clubs c ON c.external_id = 'club-sta'
JOIN seasons s ON s.season_year = 2027
JOIN competitions comp ON s.competition_id = comp.id AND comp.external_id = 'comp-sb'
WHERE p.external_id LIKE 'scfc-youth-%'
  AND NOT EXISTS (
      SELECT 1 FROM player_stints ps
      WHERE ps.player_id = p.id AND ps.club_id = c.id AND ps.season_id = s.id
  );
