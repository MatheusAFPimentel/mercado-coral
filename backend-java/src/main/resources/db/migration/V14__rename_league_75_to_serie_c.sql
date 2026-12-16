-- Renomeia o nome técnico da API-Football ('League 75') para o nome oficial legível 'Brasileirão Série C'.
UPDATE competitions
SET name = 'Brasileirão Série C'
WHERE external_id = 'apifb-league-75' OR name = 'League 75';
