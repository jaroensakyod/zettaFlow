-- Equal names group a company's saved stories into one profile highlight.
ALTER TABLE feed_stories ADD COLUMN highlight TEXT NOT NULL DEFAULT '';
CREATE INDEX company_stories ON feed_stories(company_id, expires_at DESC);
