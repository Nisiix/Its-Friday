-- Keep 0001 immutable. One index per job query, no duplicates:
-- - turns: the scheduler filters status IN ('waiting','polling','collecting'), already served by turn_current (0001).
-- - polls: the scheduler looks polls up by primary key (group_id,id); no extra index needed.
-- - outbox: outbox_ready (partial on uncertain=0, covering) replaces the generic outbox_due.
CREATE INDEX IF NOT EXISTS outbox_ready ON sheet_outbox(due_at,lease_until,group_id) WHERE uncertain=0;
DROP INDEX IF EXISTS outbox_due;
