-- NULL preserves the three existing placements for campaigns bought before selection was available.
ALTER TABLE feed_ads ADD COLUMN placements TEXT CHECK (placements IS NULL OR (json_valid(placements) AND json_array_length(placements) BETWEEN 1 AND 3));
