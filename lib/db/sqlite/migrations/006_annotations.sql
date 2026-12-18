CREATE TABLE IF NOT EXISTS annotations (
  paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY(paper_id, id)
);
