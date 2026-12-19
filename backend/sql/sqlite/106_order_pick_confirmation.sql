-- 106: idempotent, reservation-bound physical order pick confirmations.
CREATE TABLE IF NOT EXISTS sc_customer_order_pick_batches (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 order_id TEXT NOT NULL,
 idempotency_key TEXT NOT NULL,
 request_sha256 TEXT NOT NULL,
 picked_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,idempotency_key),
 FOREIGN KEY(organization_id,order_id) REFERENCES sc_customer_orders(organization_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS sc_customer_order_picks (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 batch_id TEXT NOT NULL,
 order_id TEXT NOT NULL,
 reservation_id TEXT NOT NULL,
 item_id TEXT NOT NULL,
 quantity REAL NOT NULL CHECK(quantity>0),
 picked_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 FOREIGN KEY(organization_id,batch_id) REFERENCES sc_customer_order_pick_batches(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,order_id) REFERENCES sc_customer_orders(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,reservation_id) REFERENCES sc_stock_reservations(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,item_id) REFERENCES sc_items(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_pick_batches_order ON sc_customer_order_pick_batches(organization_id,order_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_picks_order_item ON sc_customer_order_picks(organization_id,order_id,item_id);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_picks_reservation ON sc_customer_order_picks(organization_id,reservation_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_picks_batch ON sc_customer_order_picks(organization_id,batch_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_picks_order ON sc_customer_order_picks(organization_id,order_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_picks_item ON sc_customer_order_picks(organization_id,item_id);
