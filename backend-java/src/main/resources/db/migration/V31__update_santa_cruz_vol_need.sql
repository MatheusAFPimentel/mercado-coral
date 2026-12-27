-- Update Santa Cruz VOL club_need to reflect current 2027 squad (3 volantes including Joao Vitor, Fernandinho, Jhonata Brow)
UPDATE club_needs
SET priority = 'MEDIUM',
    notes = '3 volantes no elenco (João Vitor, Fernandinho e base); buscar opção pronta para rotação na Série B.'
WHERE position = 'VOL'
  AND club_id IN (SELECT id FROM clubs WHERE external_id = 'club-sta');
