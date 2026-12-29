-- Enquiries from the public forms. Safe to run more than once.
CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('builder','pilot')), name TEXT NOT NULL, contact TEXT NOT NULL, details TEXT, created TEXT NOT NULL);
