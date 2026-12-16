-- 094: persisted tenant sector, site-sector and membership grants.
-- This migration creates the authorization data model only. Runtime enforcement
-- is added separately and must fail closed until the caller consumes these rows.
BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_sites_organization_id_id
  ON public.sites(organization_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_memberships_organization_user
  ON public.memberships(organization_id,user_id);

CREATE TABLE IF NOT EXISTS public.organization_sector_assignments (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sector_code text NOT NULL CHECK (sector_code ~ '^[a-z][a-z0-9_]{1,63}$'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_by text REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id,sector_code),
  UNIQUE (organization_id,sector_code,id)
);

CREATE TABLE IF NOT EXISTS public.organization_sector_site_assignments (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  sector_code text NOT NULL,
  site_id text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_by text REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id,sector_code,site_id),
  FOREIGN KEY (organization_id,sector_code)
    REFERENCES public.organization_sector_assignments(organization_id,sector_code) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,site_id)
    REFERENCES public.sites(organization_id,id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.membership_sector_site_grants (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  user_id text NOT NULL,
  sector_code text NOT NULL,
  site_id text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  granted_by text REFERENCES public.users(id) ON DELETE SET NULL,
  revoked_by text REFERENCES public.users(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '',
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  FOREIGN KEY (organization_id,user_id)
    REFERENCES public.memberships(organization_id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,sector_code)
    REFERENCES public.organization_sector_assignments(organization_id,sector_code) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,sector_code,site_id)
    REFERENCES public.organization_sector_site_assignments(organization_id,sector_code,site_id) ON DELETE CASCADE,
  CHECK ((status='active' AND revoked_at IS NULL) OR (status='revoked' AND revoked_at IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_membership_sector_site_active
  ON public.membership_sector_site_grants(organization_id,user_id,sector_code,COALESCE(site_id,''))
  WHERE status='active';
CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_lookup
  ON public.membership_sector_site_grants(organization_id,user_id,sector_code,status,site_id);
CREATE INDEX IF NOT EXISTS idx_sector_site_assignments_lookup
  ON public.organization_sector_site_assignments(organization_id,sector_code,status,site_id);

DO $rls$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'organization_sector_assignments',
    'organization_sector_site_assignments',
    'membership_sector_site_grants'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
    EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  END LOOP;
END
$rls$;

DO $grants$
BEGIN
  -- The deployed application connects as opscore_runtime. Grant it the
  -- persisted authorization tables explicitly; opscore_app is optional and
  -- is retained only for installations that still use that role.
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
    EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON public.organization_sector_assignments TO opscore_runtime';
    EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON public.organization_sector_site_assignments TO opscore_runtime';
    EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON public.membership_sector_site_grants TO opscore_runtime';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_app') THEN
    EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON public.organization_sector_assignments TO opscore_app';
    EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON public.organization_sector_site_assignments TO opscore_app';
    EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON public.membership_sector_site_grants TO opscore_app';
  END IF;
END
$grants$;

COMMIT;
