-- 115: signed provider webhooks are system actors, not human users.
BEGIN;
ALTER TABLE public.invoice_payments
  ALTER COLUMN actor_user_id DROP NOT NULL;
COMMIT;
