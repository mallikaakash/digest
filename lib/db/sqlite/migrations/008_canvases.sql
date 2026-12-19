CREATE TABLE IF NOT EXISTS canvases (
  scope TEXT NOT NULL,
  paper_id TEXT REFERENCES papers(id) ON DELETE CASCADE,
  page INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  body TEXT NOT NULL,
  PRIMARY KEY(scope, page),
  CHECK ((scope = 'library' AND paper_id IS NULL AND page = 0)
    OR (paper_id IS NOT NULL AND scope = paper_id AND page > 0))
);
