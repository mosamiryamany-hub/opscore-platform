-- 108: customer-controlled portal notification preferences.
CREATE TABLE IF NOT EXISTS sc_customer_portal_preferences (
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 customer_id TEXT NOT NULL,
 in_app_enabled INTEGER NOT NULL DEFAULT 1 CHECK(in_app_enabled IN (0,1)),
 email_enabled INTEGER NOT NULL DEFAULT 0 CHECK(email_enabled IN (0,1)),
 sms_enabled INTEGER NOT NULL DEFAULT 0 CHECK(sms_enabled IN (0,1)),
 whatsapp_enabled INTEGER NOT NULL DEFAULT 0 CHECK(whatsapp_enabled IN (0,1)),
 order_updates INTEGER NOT NULL DEFAULT 1 CHECK(order_updates IN (0,1)),
 service_updates INTEGER NOT NULL DEFAULT 1 CHECK(service_updates IN (0,1)),
 marketing_opt_in INTEGER NOT NULL DEFAULT 0 CHECK(marketing_opt_in IN (0,1)),
 updated_at TEXT NOT NULL,
 PRIMARY KEY(organization_id,customer_id),
 FOREIGN KEY(organization_id,customer_id) REFERENCES customers(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_portal_preferences_customer ON sc_customer_portal_preferences(organization_id,customer_id);
