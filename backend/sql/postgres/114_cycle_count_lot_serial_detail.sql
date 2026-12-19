-- 114: cycle counts retain lot/serial identity for tracked inventory.
BEGIN;
ALTER TABLE public.sc_cycle_count_lines
  ADD COLUMN IF NOT EXISTS lot_id text;
DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.sc_cycle_count_lines'::regclass
      AND conname='sc_cycle_count_lines_lot_fk'
  ) THEN
    ALTER TABLE public.sc_cycle_count_lines
      ADD CONSTRAINT sc_cycle_count_lines_lot_fk
      FOREIGN KEY (organization_id,lot_id)
      REFERENCES public.sc_item_lots(organization_id,id)
      ON DELETE RESTRICT;
  END IF;
END $constraints$;
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_count_lines_lot_id
  ON public.sc_cycle_count_lines(organization_id,lot_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_cycle_count_lines_bin_lot
  ON public.sc_cycle_count_lines(organization_id,count_id,COALESCE(bin_id,''),COALESCE(lot_id,''));
CREATE OR REPLACE FUNCTION public.opscore_guard_sc_cycle_count_line_lot()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,public
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.sc_cycle_counts
    WHERE organization_id=NEW.organization_id AND id=NEW.count_id AND item_id=NEW.item_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SC_CYCLE_COUNT_LINE_ITEM_MISMATCH';
  END IF;
  IF NEW.bin_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sc_bins b
    JOIN public.sc_cycle_counts c ON c.organization_id=b.organization_id AND c.warehouse_id=b.warehouse_id
    WHERE b.organization_id=NEW.organization_id AND b.id=NEW.bin_id AND c.id=NEW.count_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SC_CYCLE_COUNT_LINE_BIN_WAREHOUSE_MISMATCH';
  END IF;
  IF NEW.lot_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sc_item_lots
    WHERE organization_id=NEW.organization_id
      AND id=NEW.lot_id
      AND item_id=NEW.item_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SC_CYCLE_COUNT_LINE_LOT_ITEM_MISMATCH';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_sc_cycle_count_line_lot_guard ON public.sc_cycle_count_lines;
CREATE TRIGGER trg_sc_cycle_count_line_lot_guard
BEFORE INSERT OR UPDATE OF organization_id,count_id,item_id,bin_id,lot_id
ON public.sc_cycle_count_lines
FOR EACH ROW EXECUTE FUNCTION public.opscore_guard_sc_cycle_count_line_lot();
COMMIT;
