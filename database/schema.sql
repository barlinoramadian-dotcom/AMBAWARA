CREATE TABLE IF NOT EXISTS file_history (
  id SERIAL PRIMARY KEY,
  session_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  filename TEXT NOT NULL,
  content TEXT NOT NULL,
  count INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS download_files (
  token TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  content TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS file_history_session_kind_created_idx
  ON file_history (session_id, kind, created_at DESC);

CREATE INDEX IF NOT EXISTS download_files_session_expiry_idx
  ON download_files (session_id, expires_at);
