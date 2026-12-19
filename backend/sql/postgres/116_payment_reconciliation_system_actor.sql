-- 116: Stripe reconciliation evidence can be attributed to the provider/system.
BEGIN;
ALTER TABLE public.payment_reconciliation_runs
  ALTER COLUMN created_by DROP NOT NULL;
DO $constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.payment_reconciliation_runs'::regclass
      AND conname='payment_reconciliation_runs_system_actor_guard'
  ) THEN
    ALTER TABLE public.payment_reconciliation_runs
      ADD CONSTRAINT payment_reconciliation_runs_system_actor_guard
      CHECK (created_by IS NOT NULL OR provider='stripe');
  END IF;
END $constraint$;
COMMIT;
