-- 110: cycle counts retain lot/serial identity for tracked inventory.
ALTER TABLE sc_cycle_count_lines ADD COLUMN lot_id TEXT;
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_count_lines_lot_id
  ON sc_cycle_count_lines(organization_id,lot_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_cycle_count_lines_bin_lot
  ON sc_cycle_count_lines(organization_id,count_id,COALESCE(bin_id,''),COALESCE(lot_id,''));
CREATE TRIGGER IF NOT EXISTS trg_sc_cycle_count_line_lot_insert
BEFORE INSERT ON sc_cycle_count_lines
WHEN NEW.lot_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM sc_item_lots
  WHERE organization_id=NEW.organization_id
    AND id=NEW.lot_id
    AND item_id=NEW.item_id
)
BEGIN
  SELECT RAISE(ABORT,'SC_CYCLE_COUNT_LINE_LOT_ITEM_MISMATCH');
END;
CREATE TRIGGER IF NOT EXISTS trg_sc_cycle_count_line_lot_update
BEFORE UPDATE OF organization_id,item_id,lot_id ON sc_cycle_count_lines
WHEN NEW.lot_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM sc_item_lots
  WHERE organization_id=NEW.organization_id
    AND id=NEW.lot_id
    AND item_id=NEW.item_id
)
BEGIN
  SELECT RAISE(ABORT,'SC_CYCLE_COUNT_LINE_LOT_ITEM_MISMATCH');
END;
