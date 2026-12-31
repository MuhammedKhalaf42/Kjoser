-- Kjoser accounts (passkeys), activity reviews and bookings. Safe to run more than once.
CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,           -- random UUID
  webauthn_id TEXT NOT NULL UNIQUE,       -- random 16 bytes (base64url), the passkey's user handle
  name        TEXT NOT NULL,              -- what other visitors see next to a review
  glyph       TEXT NOT NULL,              -- hieroglyph avatar, picked at sign-up
  admin       INTEGER NOT NULL DEFAULT 0, -- 1 lets this account read the bookings; set by hand, see migrations/0002
  created_at  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS credentials (
  id          TEXT PRIMARY KEY,           -- passkey credential id (base64url)
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key  TEXT NOT NULL,              -- JWK, JSON
  alg         INTEGER NOT NULL,           -- COSE algorithm: -7 ES256, -8 EdDSA, -257 RS256
  sign_count  INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS credentials_user ON credentials(user_id);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,           -- SHA-256 of the token; the token itself is never stored
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS challenges (
  id          TEXT PRIMARY KEY,
  challenge   TEXT NOT NULL,              -- base64url
  purpose     TEXT NOT NULL,              -- 'register' or 'login'
  origin      TEXT NOT NULL,              -- the site origin the ceremony must come from
  pending     TEXT,                       -- JSON for a sign-up in progress
  expires_at  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reviews (
  activity_id TEXT NOT NULL,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars       INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment     TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (activity_id, user_id)
);
CREATE INDEX IF NOT EXISTS reviews_activity ON reviews(activity_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS bookings (
  id          TEXT PRIMARY KEY,           -- random UUID made by the guest's page; knowing it is what lets a guest see the status
  ref         TEXT NOT NULL,              -- the reference the guest is shown, e.g. KJ-7F3Q-EG
  activity_id TEXT NOT NULL,              -- id from index.html (must be in ACTIVITY_IDS)
  date        TEXT NOT NULL,              -- YYYY-MM-DD, the guest's own calendar day
  slot        TEXT NOT NULL,              -- start time, HH:MM
  people      INTEGER NOT NULL,
  picks       TEXT NOT NULL DEFAULT '{}', -- JSON: pick-one choices, { choiceId: optionId } (e.g. transport)
  riders      INTEGER NOT NULL DEFAULT 0, -- how many of the group take the per-rider add-on (camel ride)
  addons      TEXT NOT NULL DEFAULT '[]', -- JSON: ids of the ticked add-ons
  total       REAL NOT NULL,              -- worked out by the Worker (src/pricing.js)
  currency    TEXT NOT NULL,              -- ISO 4217, e.g. USD
  name        TEXT NOT NULL,
  email       TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL,
  notes       TEXT NOT NULL DEFAULT '',
  lang        TEXT NOT NULL DEFAULT 'en', -- the language the guest booked in: en, es or zh
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,   -- set only if the guest happened to be signed in
  created_at  INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'accepted', 'declined')),
  alerted_at  INTEGER                     -- when the operator's alert went out; NULL means it hasn't
);
CREATE INDEX IF NOT EXISTS bookings_created ON bookings(created_at DESC);

-- Expired rows are swept at the start of every sign-up and login; without these the sweeps
-- read the whole table. See migrations/0001_sweep_and_rating_indexes.sql.
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS challenges_expires ON challenges(expires_at);
-- Lets the rating averages be answered from the index without reading the review rows.
CREATE INDEX IF NOT EXISTS reviews_activity_stars ON reviews(activity_id, stars);
