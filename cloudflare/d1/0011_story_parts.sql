-- Large videos are stored in individual blobs. NULL keeps existing single-file stories readable.
ALTER TABLE feed_stories ADD COLUMN parts TEXT CHECK (parts IS NULL OR json_valid(parts));
