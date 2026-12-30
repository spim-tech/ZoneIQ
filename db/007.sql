-- Messages on an order. SPIM mediates: builder and pilot each talk to SPIM, never to each other.
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  thread TEXT NOT NULL CHECK (thread IN ('builder','pilot')),
  user_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS messages_order ON messages (request_id, thread, id);
