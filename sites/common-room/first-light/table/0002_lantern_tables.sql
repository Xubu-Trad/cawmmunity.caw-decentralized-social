CREATE TABLE lantern_tables (
  code TEXT PRIMARY KEY NOT NULL CHECK(length(code)=16),
  north INTEGER NOT NULL REFERENCES hunters(id),
  south INTEGER REFERENCES hunters(id),
  listed INTEGER NOT NULL CHECK(listed IN (0,1)),
  serial INTEGER NOT NULL CHECK(serial>0),
  opened INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  chatter INTEGER NOT NULL DEFAULT 0 CHECK(chatter>=0),
  messages TEXT NOT NULL DEFAULT '[]' CHECK(length(messages)<=4096),
  said_n INTEGER NOT NULL DEFAULT 0,
  said_s INTEGER NOT NULL DEFAULT 0,
  room TEXT NOT NULL CHECK(length(room)<=4096),
  CHECK (south IS NULL OR (south<>north AND listed=0))
);
--> statement-breakpoint
CREATE INDEX lantern_expiry ON lantern_tables(expires);
--> statement-breakpoint
CREATE INDEX lantern_host ON lantern_tables(north);
--> statement-breakpoint
CREATE INDEX lantern_guest ON lantern_tables(south);
