-- Bookings, and the flag that says who is allowed to read them.
--
-- Run against the live database with:
--   cd api && npx wrangler d1 execute kjoser --remote --file migrations/0002_admin_and_bookings.sql
--
-- The CREATE statements are safe to run more than once. The ALTER is not: SQLite has no
-- "ADD COLUMN IF NOT EXISTS", so running this twice fails on that line with "duplicate column
-- name: admin". That is harmless - it means the column is already there - but it does stop the
-- rest of the file, so run the ALTER on its own if you ever need to re-run the CREATEs.

CREATE TABLE IF NOT EXISTS bookings (
  id          TEXT PRIMARY KEY,           -- random UUID made by the guest's page; knowing it is what lets a guest see the status
  ref         TEXT NOT NULL,              -- the reference the guest is shown, e.g. KJ-7F3Q-EG
  activity_id TEXT NOT NULL,              -- id from index.html (must be in ACTIVITY_IDS)
  date        TEXT NOT NULL,              -- YYYY-MM-DD, the guest's own calendar day
  slot        TEXT NOT NULL,              -- start time, HH:MM
  people      INTEGER NOT NULL,
  picks       TEXT NOT NULL DEFAULT '{}', -- JSON: pick-one choices, { choiceId: optionId }
  riders      INTEGER NOT NULL DEFAULT 0, -- how many of the group take the per-rider add-on
  addons      TEXT NOT NULL DEFAULT '[]', -- JSON: ids of the ticked add-ons
  total       REAL NOT NULL,              -- worked out by the Worker (src/pricing.js)
  currency    TEXT NOT NULL,              -- ISO 4217, e.g. USD
  name        TEXT NOT NULL,
  email       TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL,
  notes       TEXT NOT NULL DEFAULT '',
  lang        TEXT NOT NULL DEFAULT 'en', -- the language the guest booked in: en, es or zh
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'accepted', 'declined')),
  alerted_at  INTEGER                     -- when the operator's alert went out; NULL means it hasn't
);
CREATE INDEX IF NOT EXISTS bookings_created ON bookings(created_at DESC);

-- Only an account with admin = 1 can read the bookings. Nobody has it until you give it to
-- yourself: sign in on the site with your passkey, then find your account and set the flag.
--   npx wrangler d1 execute kjoser --remote --command "SELECT id, name, created_at FROM users;"
--   npx wrangler d1 execute kjoser --remote --command "UPDATE users SET admin = 1 WHERE id = '<your id>';"
ALTER TABLE users ADD COLUMN admin INTEGER NOT NULL DEFAULT 0;
