-- One nullable field on new, approved threads. Existing notes stay intact.
-- Keep a single stable note id and a single body for earlier readers.
ALTER TABLE notes ADD COLUMN thread_sizes TEXT;
