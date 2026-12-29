-- Additive: run after schema.sql. Safe to run more than once.
CREATE TABLE IF NOT EXISTS places (id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('road','site')), city TEXT NOT NULL, geometry TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS captures (id INTEGER PRIMARY KEY, place_id INTEGER NOT NULL, pilot_id INTEGER, date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved')), path TEXT NOT NULL, footprint TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS compliance (user_id INTEGER PRIMARY KEY, cert_no TEXT, cert_expiry TEXT, uin TEXT, insurance_expiry TEXT);
