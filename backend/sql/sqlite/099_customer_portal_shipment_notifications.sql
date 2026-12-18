-- 099: customer-scoped, durable in-portal shipment notifications.
CREATE TABLE IF NOT EXISTS sc_customer_portal_notifications (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 customer_id TEXT NOT NULL,
 order_id TEXT NOT NULL,
 event_id TEXT NOT NULL,
 event_type TEXT NOT NULL CHECK(event_type IN ('commerce.order.shipped.v1')),
 title TEXT NOT NULL,
 body TEXT NOT NULL,
 correlation_id TEXT NOT NULL,
 created_at TEXT NOT NULL,
 read_at TEXT,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,event_id),
 FOREIGN KEY(organization_id,customer_id) REFERENCES customers(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,order_id) REFERENCES sc_customer_orders(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_portal_notifications_customer_created
 ON sc_customer_portal_notifications(organization_id,customer_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_portal_notifications_order
 ON sc_customer_portal_notifications(organization_id,order_id);
