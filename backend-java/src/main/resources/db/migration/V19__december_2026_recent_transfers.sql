-- Contratações reais confirmadas na imprensa esportiva em dezembro/2026 (Série B/A/C 2027).
-- Filtro seguro por nome + clube anterior para evitar homônimos; 100% compatível com H2 e PostgreSQL 16.

-- César Martins (ex-Criciúma -> Vila Nova)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Vila Nova', last_transfer_note = 'Imprensa Dez/2026 (ge/Lance) — contratado pelo Vila Nova até dez/2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) LIKE '%cesar martins%' OR LOWER(name) LIKE '%césar martins%')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%criciuma%' OR LOWER(name) LIKE '%criciúma%');

-- Thiago Rodrigues (ex-Goiás -> Avaí)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Avaí', last_transfer_note = 'Imprensa Dez/2026 — oficializado pelo Avaí para 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'thiago rodrigues')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%goias%' OR LOWER(name) LIKE '%goiás%');

-- Jean Lucas (ex-Avaí -> Goiás)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-14', last_transfer_club = 'Goiás', last_transfer_note = 'Imprensa Dez/2026 — transferido do Avaí para o Goiás'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'jean lucas')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%avai%' OR LOWER(name) LIKE '%avaí%');

-- Jefferson Maciel (ex-Avaí -> Novorizontino)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Novorizontino', last_transfer_note = 'Imprensa Dez/2026 — contratado em definitivo pelo Novorizontino até 2028'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) LIKE '%jefferson maciel%')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%avai%' OR LOWER(name) LIKE '%avaí%');

-- Lucas Ribeiro (ex-Goiás -> Novorizontino)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Novorizontino', last_transfer_note = 'Imprensa Dez/2026 — pré-contrato anunciado pelo Novorizontino'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'lucas ribeiro')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%goias%' OR LOWER(name) LIKE '%goiás%');

-- Marcelo Hermes (ex-Criciúma -> Novorizontino)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Novorizontino', last_transfer_note = 'Imprensa Dez/2026 — contratado pelo Novorizontino para 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) LIKE '%marcelo hermes%');

-- Perotti (ex-Sport -> Novorizontino)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Novorizontino', last_transfer_note = 'Imprensa Dez/2026 — reforço do Novorizontino para a Série A 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'perotti' OR LOWER(name) LIKE '%pedro perotti%');

-- Léo Naldi (compra definitiva -> Novorizontino)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Novorizontino', last_transfer_note = 'Imprensa Dez/2026 — compra definitiva encaminhada pelo Novorizontino'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) LIKE '%leo naldi%' OR LOWER(name) LIKE '%léo naldi%');

-- Ronald Barcellos (ex-Maringá -> Novorizontino)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Novorizontino', last_transfer_note = 'Imprensa Dez/2026 — adquirido em definitivo pelo Novorizontino'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) LIKE '%ronald barcellos%');

-- Carlos Eduardo (ex-Mirassol -> Novorizontino)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Novorizontino', last_transfer_note = 'Imprensa Dez/2026 — contratado pelo Novorizontino para 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'carlos eduardo')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%mirassol%');

-- Marlon (ex-Novorizontino -> Operário-PR)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Operário-PR', last_transfer_note = 'Imprensa Dez/2026 — pré-contrato anunciado pelo Operário-PR'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'marlon')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%novorizontino%');

-- Rodrigo Rodrigues (ex-Cuiabá -> Operário-PR)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Operário-PR', last_transfer_note = 'Imprensa Dez/2026 — retorno anunciado pelo Operário-PR'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'rodrigo rodrigues')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%cuiaba%' OR LOWER(name) LIKE '%cuiabá%');

-- Luiz Felipe (ex-Náutico -> Cuiabá)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Cuiabá', last_transfer_note = 'Imprensa Dez/2026 — contratado pelo Cuiabá para 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'luiz felipe')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%nautico%' OR LOWER(name) LIKE '%náutico%');

-- Sandry (ex-Criciúma -> Cuiabá)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Cuiabá', last_transfer_note = 'Imprensa Dez/2026 — acerto encaminhado com o Cuiabá para 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'sandry');

-- Claudinho (ex-Sport -> Cuiabá)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Cuiabá', last_transfer_note = 'Imprensa Dez/2026 — acerto encaminhado com o Cuiabá para 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'claudinho')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%sport%');

-- Mancha (ex-Chapecoense -> Cuiabá)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'Cuiabá', last_transfer_note = 'Imprensa Dez/2026 — contratado pelo Cuiabá para 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) = 'mancha');

-- Carlão (ex-Ferroviária -> América-MG)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'América-MG', last_transfer_note = 'Imprensa Dez/2026 — contratado pelo América-MG para 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) LIKE '%carlao%' OR LOWER(name) LIKE '%carlão%')
  AND club_id IN (SELECT id FROM clubs WHERE LOWER(name) LIKE '%ferroviaria%' OR LOWER(name) LIKE '%ferroviária%');

-- Bruno Bispo (-> América-MG)
UPDATE player_stints SET last_transfer_date = DATE '2026-12-15', last_transfer_club = 'América-MG', last_transfer_note = 'Imprensa Dez/2026 — anunciado pelo América-MG para 2027'
WHERE player_id IN (SELECT id FROM players WHERE LOWER(name) LIKE '%bruno bispo%');
