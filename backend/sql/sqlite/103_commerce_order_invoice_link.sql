-- 103: link one issued invoice to a commerce order.
ALTER TABLE sc_customer_orders ADD COLUMN invoice_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_invoices_org_id ON invoices(organization_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_customer_orders_invoice_id ON sc_customer_orders(organization_id,invoice_id) WHERE invoice_id IS NOT NULL;
