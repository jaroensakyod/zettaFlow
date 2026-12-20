ALTER TABLE feed_stories ADD COLUMN has_cover INTEGER NOT NULL DEFAULT 0 CHECK (has_cover IN (0,1));
