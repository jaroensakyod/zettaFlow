-- Private blob name, written in the same transaction as the coin purchase.
ALTER TABLE feed_ads ADD COLUMN media_key TEXT;
