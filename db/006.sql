-- Order extras, hand-recorded payments, preview pictures and alert read marks. Safe to run more than once.
CREATE TABLE IF NOT EXISTS order_extra (request_id INTEGER PRIMARY KEY, cancel_reason TEXT, cancelled_by TEXT, tour_url TEXT);
CREATE TABLE IF NOT EXISTS payments (id INTEGER PRIMARY KEY, request_id INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('builder','pilot')), pilot_id INTEGER, amount INTEGER NOT NULL, date TEXT NOT NULL, ref TEXT NOT NULL, UNIQUE (request_id, kind, amount, date, ref));
CREATE TABLE IF NOT EXISTS previews (id INTEGER PRIMARY KEY, place_id INTEGER NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS seen (user_id INTEGER NOT NULL, request_id INTEGER NOT NULL, state TEXT NOT NULL, PRIMARY KEY (user_id, request_id));
