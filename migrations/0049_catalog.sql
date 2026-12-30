CREATE TABLE IF NOT EXISTS catalog_edits (
  source_id TEXT PRIMARY KEY, data TEXT NOT NULL, changed_at TEXT NOT NULL
);
