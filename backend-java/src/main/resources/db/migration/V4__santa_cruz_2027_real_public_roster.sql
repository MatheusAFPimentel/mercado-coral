-- SPEC-002: Clean fictional V2 demo records and load exclusively the 18 real public Santa Cruz FC 2027 squad players.
-- Zero invented statistics, birth dates, contract dates, or salary tiers.

DELETE FROM scouting_shortlists;
DELETE FROM club_needs;
DELETE FROM player_season_summaries;
DELETE FROM player_match_stats;
DELETE FROM matches;
DELETE FROM player_stints;
DELETE FROM players;

-- 1. Remanescentes (6)
INSERT INTO players (external_id, name, birth_date, nationality, primary_position, secondary_position, preferred_foot, height_cm, photo_url, data_confidence, data_source, source_note)
VALUES
    ('sta-2027-gabriel-souza', 'Gabriel Souza', NULL, 'Brasil', 'GOL', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-thiago-ennes', 'Thiago Ennes', NULL, 'Brasil', 'LAT', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-william-alves', 'William Alves', NULL, 'Brasil', 'ZAG', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-renato', 'Renato', NULL, 'Brasil', 'ATA', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-vini-hora', 'Vini Hora', NULL, 'Brasil', 'PON', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-everaldo', 'Everaldo', NULL, 'Brasil', 'PON', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)');

-- 2. Reforços anunciados / noticiados (12)
INSERT INTO players (external_id, name, birth_date, nationality, primary_position, secondary_position, preferred_foot, height_cm, photo_url, data_confidence, data_source, source_note)
VALUES
    ('sta-2027-matheus-albino', 'Matheus Albino', NULL, 'Brasil', 'GOL', NULL, NULL, NULL, NULL, 'OFFICIAL', 'Santa Cruz FC Oficial', 'Anúncio oficial do Santa Cruz FC (dez/2026)'),
    ('sta-2027-gabriel-mesquita', 'Gabriel Mesquita', NULL, 'Brasil', 'GOL', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-ricardo-graca', 'Ricardo Graça', NULL, 'Brasil', 'ZAG', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-ricardo-silva', 'Ricardo Silva', NULL, 'Brasil', 'ZAG', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-igor-inocencio', 'Igor Inocêncio', NULL, 'Brasil', 'LAT', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-guilherme-sitya', 'Guilherme Sityá', NULL, 'Brasil', 'LAT', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-savio', 'Sávio', NULL, 'Brasil', 'LAT', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-fernandinho', 'Fernandinho', NULL, 'Brasil', 'VOL', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-kauan-lindes', 'Kauan Lindes', NULL, 'Brasil', 'MEI', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-anselmo-ramon', 'Anselmo Ramon', NULL, 'Brasil', 'ATA', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-helio-borges', 'Hélio Borges', NULL, 'Brasil', 'PON', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)'),
    ('sta-2027-andre-bava', 'André Bava', NULL, 'Brasil', 'ATA', NULL, NULL, NULL, NULL, 'NEWS_RUMOR', 'Imprensa esportiva', 'Imprensa esportiva (Diário de Pernambuco / PE360 — dez/2026)');

-- 3. Vínculos no Santa Cruz FC para a temporada 2027 (comp-sb / 2027) sem inventar camisa, contrato ou salário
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
WHERE p.external_id LIKE 'sta-2027-%';

-- 4. Carências iniciais objetivas baseadas na contagem real do elenco público 2027
INSERT INTO club_needs (club_id, season_id, position, priority, min_minutes_pct, max_age, max_salary_tier, notes)
SELECT c.id, s.id, 'VOL', 'HIGH', 50.00, 30, 2, 'Apenas 1 volante listado no elenco público 2027 (Fernandinho).'
FROM clubs c
JOIN seasons s ON s.season_year = 2027
JOIN competitions comp ON s.competition_id = comp.id AND comp.external_id = 'comp-sb'
WHERE c.external_id = 'club-sta';

INSERT INTO club_needs (club_id, season_id, position, priority, min_minutes_pct, max_age, max_salary_tier, notes)
SELECT c.id, s.id, 'MEI', 'HIGH', 50.00, 30, 2, 'Apenas 1 meia listado no elenco público 2027 (Kauan Lindes).'
FROM clubs c
JOIN seasons s ON s.season_year = 2027
JOIN competitions comp ON s.competition_id = comp.id AND comp.external_id = 'comp-sb'
WHERE c.external_id = 'club-sta';
