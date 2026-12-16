-- SPEC-011: Corrige nomes com mojibake UTF-8 inseridos em V6 e V9 sem alterar migrações anteriores.

UPDATE players
SET name = 'João Miguel'
WHERE external_id = 'apifb-player-452915';

UPDATE players
SET name = 'Isaías Pereira'
WHERE external_id = 'apifb-player-504290';

UPDATE players
SET name = 'João Pedro Chermont'
WHERE external_id = 'apifb-player-414394';
