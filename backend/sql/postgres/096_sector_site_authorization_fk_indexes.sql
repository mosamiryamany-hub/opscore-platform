BEGIN;

-- Preserve tenant-qualified identity for authorization grants. The global
-- primary key remains unchanged; this composite key supports tenant-safe joins.
DO $constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.membership_sector_site_grants'::regclass
      AND conname='uq_membership_sector_site_grants_org_id'
      AND contype='u'
  ) THEN
    ALTER TABLE public.membership_sector_site_grants
      ADD CONSTRAINT uq_membership_sector_site_grants_org_id UNIQUE (organization_id,id);
  END IF;
END
$constraint$;

-- Cover every new foreign key introduced by migrations 094 and 095 with a
-- valid, non-partial B-tree index whose leading columns match the FK order.
CREATE INDEX IF NOT EXISTS idx_organization_sector_assignments_created_by
  ON public.organization_sector_assignments(created_by);
CREATE INDEX IF NOT EXISTS idx_organization_sector_site_assignments_created_by
  ON public.organization_sector_site_assignments(created_by);
CREATE INDEX IF NOT EXISTS idx_organization_sector_site_assignments_org_site
  ON public.organization_sector_site_assignments(organization_id,site_id);
CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_granted_by
  ON public.membership_sector_site_grants(granted_by);
CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_revoked_by
  ON public.membership_sector_site_grants(revoked_by);
CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_org_sector
  ON public.membership_sector_site_grants(organization_id,sector_code);
CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_org_sector_site
  ON public.membership_sector_site_grants(organization_id,sector_code,site_id);
CREATE INDEX IF NOT EXISTS idx_sc_warehouses_org_site
  ON public.sc_warehouses(organization_id,site_id);

COMMIT;
