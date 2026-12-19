CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts5(content, section, content='chunks', content_rowid='rowid', tokenize='porter unicode61');
INSERT INTO passages(passages) VALUES('rebuild');
CREATE TRIGGER IF NOT EXISTS passages_insert AFTER INSERT ON chunks BEGIN
  INSERT INTO passages(rowid,content,section) VALUES(new.rowid,new.content,new.section);
END;
CREATE TRIGGER IF NOT EXISTS passages_delete AFTER DELETE ON chunks BEGIN
  INSERT INTO passages(passages,rowid,content,section) VALUES('delete',old.rowid,old.content,old.section);
END;
CREATE TRIGGER IF NOT EXISTS passages_update AFTER UPDATE OF content,section ON chunks BEGIN
  INSERT INTO passages(passages,rowid,content,section) VALUES('delete',old.rowid,old.content,old.section);
  INSERT INTO passages(rowid,content,section) VALUES(new.rowid,new.content,new.section);
END;
CREATE TABLE IF NOT EXISTS visual_pages (
  paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  page INTEGER NOT NULL, model TEXT NOT NULL, body TEXT NOT NULL,
  PRIMARY KEY(paper_id,page)
);
