-- Pair with ingestion_queue on ingestions. Each status is read oldest first.
CREATE INDEX IF NOT EXISTS notification_outbox_queue ON notification_outbox (status, created_at);
