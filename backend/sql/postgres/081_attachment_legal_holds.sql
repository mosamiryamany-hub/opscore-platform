-- Section 8 item 138: tenant-scoped legal hold on attachments.
BEGIN;

CREATE TABLE IF NOT EXISTS public.attachment_legal_holds (
  attachment_id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  held INTEGER NOT NULL DEFAULT 1 CHECK (held IN (0, 1)),
  reason TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attachment_legal_holds_org
  ON public.attachment_legal_holds (organization_id, held);

COMMIT;
