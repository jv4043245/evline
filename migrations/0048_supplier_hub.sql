CREATE TABLE IF NOT EXISTS supplier_room (
 id INTEGER PRIMARY KEY, supplier_id TEXT NOT NULL, sender TEXT NOT NULL,
 ru TEXT NOT NULL, cn TEXT NOT NULL, attachment TEXT, created_at TEXT NOT NULL,
 telegram_chat TEXT, telegram_message TEXT, UNIQUE(telegram_chat,telegram_message)
);
CREATE INDEX IF NOT EXISTS supplier_room_supplier ON supplier_room(supplier_id,id);
CREATE TABLE IF NOT EXISTS supplier_reads (
 supplier_id TEXT NOT NULL, thread TEXT NOT NULL, reader TEXT NOT NULL, seen TEXT NOT NULL,
 PRIMARY KEY(supplier_id,thread,reader)
);
CREATE TABLE IF NOT EXISTS supplier_quote_amounts (
 quote_id TEXT PRIMARY KEY REFERENCES supplier_quotes(id) ON DELETE CASCADE,
 unit_cny REAL NOT NULL, freight_cny REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS supplier_followup (
 request_id TEXT PRIMARY KEY REFERENCES supplier_requests(id) ON DELETE CASCADE,
 received_at TEXT, resolution TEXT, resolved_by TEXT, resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS supplier_event_thread_date ON supplier_tracking_events(supplier_request_id,created_at);
