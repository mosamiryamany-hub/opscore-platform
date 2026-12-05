-- Section 8 item 138: attachment legal hold (tenant-scoped)
CREATE TABLE IF NOT EXISTS attachment_legal_holds (
  attachment_id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  held INTEGER NOT NULL DEFAULT 1 CHECK (held IN (0, 1)),
  reason TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_attachment_legal_holds_org ON attachment_legal_holds (organization_id, held);
ALTER TABLE attachment_legal_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachment_legal_holds FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS attachment_legal_holds_tenant ON attachment_legal_holds;
CREATE POLICY attachment_legal_holds_tenant ON attachment_legal_holds
  FOR ALL
  USING (organization_id = current_setting('app.organization_id', true))
  WITH CHECK (organization_id = current_setting('app.organization_id', true));
