-- 100: repair portal notification catalog postconditions after 099 apply.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sc_customer_portal_notifications (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 customer_id text NOT NULL,
 order_id text NOT NULL,
 event_id text NOT NULL,
 event_type text NOT NULL CHECK (event_type IN ('commerce.order.shipped.v1')),
 title text NOT NULL,
 body text NOT NULL,
 correlation_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 UNIQUE (organization_id,id),
 UNIQUE (organization_id,event_id)
);
-- Locate tenant FKs by their actual catalog structure, not generated names (PostgreSQL truncates long identifiers).
DO $fk$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint f
    WHERE f.conrelid='public.sc_customer_portal_notifications'::regclass
      AND f.contype='f'
      AND f.confrelid='public.customers'::regclass
      AND f.convalidated
      AND f.confdeltype='c'
      AND f.conkey=ARRAY[
        (SELECT a.attnum FROM pg_catalog.pg_attribute a WHERE a.attrelid='public.sc_customer_portal_notifications'::regclass AND a.attname='organization_id' AND NOT a.attisdropped),
        (SELECT a.attnum FROM pg_catalog.pg_attribute a WHERE a.attrelid='public.sc_customer_portal_notifications'::regclass AND a.attname='customer_id' AND NOT a.attisdropped)
      ]::smallint[]
      AND f.confkey=ARRAY[
        (SELECT a.attnum FROM pg_catalog.pg_attribute a WHERE a.attrelid='public.customers'::regclass AND a.attname='organization_id' AND NOT a.attisdropped),
        (SELECT a.attnum FROM pg_catalog.pg_attribute a WHERE a.attrelid='public.customers'::regclass AND a.attname='id' AND NOT a.attisdropped)
      ]::smallint[]
  ) THEN
    ALTER TABLE public.sc_customer_portal_notifications
      ADD CONSTRAINT sc_portal_notifications_customer_tenant_fkey
      FOREIGN KEY (organization_id,customer_id) REFERENCES public.customers(organization_id,id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint f
    WHERE f.conrelid='public.sc_customer_portal_notifications'::regclass
      AND f.contype='f'
      AND f.confrelid='public.sc_customer_orders'::regclass
      AND f.convalidated
      AND f.confdeltype='c'
      AND f.conkey=ARRAY[
        (SELECT a.attnum FROM pg_catalog.pg_attribute a WHERE a.attrelid='public.sc_customer_portal_notifications'::regclass AND a.attname='organization_id' AND NOT a.attisdropped),
        (SELECT a.attnum FROM pg_catalog.pg_attribute a WHERE a.attrelid='public.sc_customer_portal_notifications'::regclass AND a.attname='order_id' AND NOT a.attisdropped)
      ]::smallint[]
      AND f.confkey=ARRAY[
        (SELECT a.attnum FROM pg_catalog.pg_attribute a WHERE a.attrelid='public.sc_customer_orders'::regclass AND a.attname='organization_id' AND NOT a.attisdropped),
        (SELECT a.attnum FROM pg_catalog.pg_attribute a WHERE a.attrelid='public.sc_customer_orders'::regclass AND a.attname='id' AND NOT a.attisdropped)
      ]::smallint[]
  ) THEN
    ALTER TABLE public.sc_customer_portal_notifications
      ADD CONSTRAINT sc_portal_notifications_order_tenant_fkey
      FOREIGN KEY (organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id,id) ON DELETE CASCADE;
  END IF;
END $fk$;
CREATE INDEX IF NOT EXISTS idx_sc_portal_notifications_customer_created
 ON public.sc_customer_portal_notifications(organization_id,customer_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sc_portal_notifications_order
 ON public.sc_customer_portal_notifications(organization_id,order_id);
DO $rls$
BEGIN
 EXECUTE 'ALTER TABLE public.sc_customer_portal_notifications ENABLE ROW LEVEL SECURITY';
 EXECUTE 'ALTER TABLE public.sc_customer_portal_notifications FORCE ROW LEVEL SECURITY';
 IF EXISTS (
   SELECT 1 FROM pg_catalog.pg_policy
   WHERE polrelid='public.sc_customer_portal_notifications'::regclass
     AND polname='opscore_tenant_isolation'
 ) THEN
   EXECUTE 'DROP POLICY opscore_tenant_isolation ON public.sc_customer_portal_notifications';
 END IF;
 IF EXISTS (
   SELECT 1 FROM pg_catalog.pg_policy
   WHERE polrelid='public.sc_customer_portal_notifications'::regclass
     AND polname='opscore_tenant_boundary_guard'
 ) THEN
   EXECUTE 'DROP POLICY opscore_tenant_boundary_guard ON public.sc_customer_portal_notifications';
 END IF;
 EXECUTE 'CREATE POLICY opscore_tenant_isolation ON public.sc_customer_portal_notifications USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())';
 EXECUTE 'CREATE POLICY opscore_tenant_boundary_guard ON public.sc_customer_portal_notifications AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())';
 EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.sc_customer_portal_notifications FROM PUBLIC';
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  EXECUTE 'REVOKE ALL ON TABLE public.sc_customer_portal_notifications FROM opscore_runtime';
  EXECUTE 'GRANT SELECT, INSERT, UPDATE ON TABLE public.sc_customer_portal_notifications TO opscore_runtime';
 END IF;
END $rls$;
COMMIT;
