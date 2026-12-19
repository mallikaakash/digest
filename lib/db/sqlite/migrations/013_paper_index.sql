CREATE TABLE paper_sources (
 paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
 revision TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
 body TEXT NOT NULL, analysis TEXT, PRIMARY KEY(paper_id,revision)
);
CREATE UNIQUE INDEX current_source ON paper_sources(paper_id) WHERE active=1;
CREATE TABLE index_steps (
 paper_id TEXT NOT NULL, revision TEXT NOT NULL, fingerprint TEXT NOT NULL,
 result TEXT NOT NULL, PRIMARY KEY(paper_id,revision,fingerprint),
 FOREIGN KEY(paper_id,revision) REFERENCES paper_sources(paper_id,revision) ON DELETE CASCADE
);
CREATE TABLE source_files (
 paper_id TEXT NOT NULL, revision TEXT NOT NULL, bytes BLOB NOT NULL,
 PRIMARY KEY(paper_id,revision),
 FOREIGN KEY(paper_id,revision) REFERENCES paper_sources(paper_id,revision) ON DELETE CASCADE
);
