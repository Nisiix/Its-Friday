-- Keep the original schema migration immutable; replace the outbox index with a better one.
-- Turn and poll jobs already use turn_current and the polls primary key: no extra index needed.
CREATE INDEX outbox_ready ON sheet_outbox(due_at,lease_until,group_id) WHERE uncertain=0;
DROP INDEX IF EXISTS outbox_due;
