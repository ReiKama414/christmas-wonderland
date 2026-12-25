-- Christmas Wonderland initial schema
CREATE TABLE IF NOT EXISTS works (
  id               TEXT PRIMARY KEY,
  kind             TEXT NOT NULL CHECK (kind IN ('2d', '3d')),
  title            TEXT NOT NULL DEFAULT '',
  owner_name       TEXT NOT NULL DEFAULT '',
  owner_token_hash TEXT NOT NULL,
  edit_key_hash    TEXT,
  visibility       TEXT NOT NULL DEFAULT 'unlisted' CHECK (visibility IN ('public', 'unlisted', 'private')),
  allow_decorate   BOOLEAN NOT NULL DEFAULT TRUE,
  require_approval BOOLEAN NOT NULL DEFAULT FALSE,
  unlock_at        TIMESTAMPTZ,
  year             INTEGER NOT NULL,
  doc              JSONB NOT NULL,
  thumbnail_key    TEXT,
  revision         INTEGER NOT NULL DEFAULT 1,
  creator_ip       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at       TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS works_public_idx ON works (visibility, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS works_creator_ip_idx ON works (creator_ip) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS messages (
  id                TEXT PRIMARY KEY,
  work_id           TEXT NOT NULL REFERENCES works (id) ON DELETE CASCADE,
  author_name       TEXT,
  body              TEXT NOT NULL,
  is_secret         BOOLEAN NOT NULL DEFAULT FALSE,
  unlock_at         TIMESTAMPTZ,
  status            TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'hidden')),
  placement         JSONB,
  sender_token_hash TEXT,
  sender_ip         TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_work_idx ON messages (work_id, created_at);
CREATE INDEX IF NOT EXISTS messages_work_ip_idx ON messages (work_id, sender_ip);

CREATE TABLE IF NOT EXISTS uploads (
  id         TEXT PRIMARY KEY,
  key        TEXT NOT NULL UNIQUE,
  mime       TEXT NOT NULL,
  size       INTEGER NOT NULL,
  uploader_ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
