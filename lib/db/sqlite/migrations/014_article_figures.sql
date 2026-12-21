CREATE TABLE article_figures (
 paper_id TEXT NOT NULL, revision TEXT NOT NULL, digest TEXT NOT NULL,
 format TEXT NOT NULL CHECK(format IN ('png','jpg')), bytes BLOB NOT NULL,
 PRIMARY KEY(paper_id,revision,digest),
 FOREIGN KEY(paper_id,revision) REFERENCES paper_sources(paper_id,revision) ON DELETE CASCADE
);
