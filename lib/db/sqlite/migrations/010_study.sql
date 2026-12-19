ALTER TABLE papers ADD COLUMN source_url TEXT;
CREATE INDEX IF NOT EXISTS papers_source_url ON papers(source_url);
CREATE TABLE IF NOT EXISTS study_guides(
 paper_id TEXT PRIMARY KEY REFERENCES papers(id) ON DELETE CASCADE,
 body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS paper_dialogue(
 id INTEGER PRIMARY KEY,
 paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
 question TEXT NOT NULL,
 answer TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS paper_dialogue_paper ON paper_dialogue(paper_id,id);
CREATE TABLE IF NOT EXISTS paper_archives(
 paper_id TEXT PRIMARY KEY REFERENCES papers(id) ON DELETE CASCADE,
 repository TEXT NOT NULL, url TEXT NOT NULL, saved_at TEXT NOT NULL, reflection TEXT NOT NULL DEFAULT ''
);
