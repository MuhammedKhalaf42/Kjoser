-- Kjoser accounts (passkeys) and activity reviews. Safe to run more than once.
CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,           -- random UUID
  webauthn_id TEXT NOT NULL UNIQUE,       -- random 16 bytes (base64url), the passkey's user handle
  name        TEXT NOT NULL,              -- what other visitors see next to a review
  glyph       TEXT NOT NULL,              -- hieroglyph avatar, picked at sign-up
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
