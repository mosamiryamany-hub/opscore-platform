-- 107: link one issued invoice to a commerce order.
BEGIN;
ALTER TABLE public.sc_customer_orders ADD COLUMN IF NOT EXISTS invoice_id text;
CREATE UNIQUE INDEX IF NOT EXISTS uq_invoices_org_id ON public.invoices(organization_id,id);
DO $fk$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.sc_customer_orders'::regclass AND conname='sc_customer_orders_invoice_tenant_fkey') THEN
  ALTER TABLE public.sc_customer_orders ADD CONSTRAINT sc_customer_orders_invoice_tenant_fkey
   FOREIGN KEY(organization_id,invoice_id) REFERENCES public.invoices(organization_id,id) ON DELETE SET NULL (invoice_id);
 END IF;
END $fk$;
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_orders_invoice_tenant ON public.sc_customer_orders(organization_id,invoice_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_customer_orders_invoice_id ON public.sc_customer_orders(organization_id,invoice_id) WHERE invoice_id IS NOT NULL;
COMMIT;
