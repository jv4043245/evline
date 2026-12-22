CREATE TABLE IF NOT EXISTS order_catalog (
  order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  actor TEXT NOT NULL,
  data_json TEXT NOT NULL
);
