CREATE TABLE hunters (
  id INTEGER PRIMARY KEY,
  principal TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  about TEXT NOT NULL,
  portrait TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author INTEGER NOT NULL REFERENCES hunters(id),
  body TEXT NOT NULL,
  board TEXT NOT NULL,
  parent INTEGER REFERENCES notes(id),
  stamp INTEGER NOT NULL,
  request TEXT NOT NULL,
  removed INTEGER NOT NULL DEFAULT 0,
  UNIQUE(author,request)
);
--> statement-breakpoint
CREATE INDEX notes_by_board ON notes(board,id);
--> statement-breakpoint
CREATE INDEX notes_by_parent ON notes(parent,id);
--> statement-breakpoint
CREATE INDEX notes_by_owner ON notes(author,stamp);
--> statement-breakpoint
CREATE TABLE marks (
  hunter INTEGER NOT NULL REFERENCES hunters(id),
  note INTEGER NOT NULL REFERENCES notes(id),
  action TEXT NOT NULL CHECK(action IN ('like','recaw')),
  PRIMARY KEY(note,action,hunter)
);
--> statement-breakpoint
CREATE TABLE flock (
  follower INTEGER NOT NULL REFERENCES hunters(id),
  author INTEGER NOT NULL REFERENCES hunters(id),
  PRIMARY KEY(follower,author)
);
--> statement-breakpoint
CREATE INDEX followers_by_name ON flock(author);
