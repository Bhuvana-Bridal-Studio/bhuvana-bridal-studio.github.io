CREATE TABLE IF NOT EXISTS blocked_dates (
  block_date TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
