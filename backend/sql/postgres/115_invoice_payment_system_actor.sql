-- 115: signed provider webhooks are system actors, not human users.
BEGIN;
ALTER TABLE public.invoice_payments
  ALTER COLUMN actor_user_id DROP NOT NULL;
DO $constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.invoice_payments'::regclass
      AND conname='invoice_payments_system_actor_guard'
  ) THEN
    ALTER TABLE public.invoice_payments
      ADD CONSTRAINT invoice_payments_system_actor_guard
      CHECK (actor_user_id IS NOT NULL OR source='stripe');
  END IF;
END $constraint$;
COMMIT;
