CREATE TABLE IF NOT EXISTS papers (
  id TEXT PRIMARY KEY NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('arxiv', 'upload')),
  arxiv_id TEXT,
  title TEXT NOT NULL,
  authors TEXT,
  abstract TEXT,
  file_path TEXT,
  ingest_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    ingest_status IN ('pending', 'processing', 'ready', 'failed')
  ),
  ingest_error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS papers_arxiv_id_unique ON papers (arxiv_id)
WHERE arxiv_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS chunks (
  id TEXT PRIMARY KEY NOT NULL,
  paper_id TEXT NOT NULL REFERENCES papers (id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  section TEXT,
  page INTEGER,
  embedding BLOB,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS chunks_paper_id_idx ON chunks (paper_id);