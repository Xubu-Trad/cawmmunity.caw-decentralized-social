-- Existing posts have no media. Keep labels separate so feeds never download
-- picture bytes. Insertion, retry and author removal stay single statements.
ALTER TABLE notes ADD COLUMN photos TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE notes ADD COLUMN photo_labels TEXT NOT NULL DEFAULT '[]';
