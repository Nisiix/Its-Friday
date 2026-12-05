-- Keep the original schema migration immutable; index the existing job predicates.
CREATE INDEX turn_job_status ON turns(json_extract(body,'$.status'),group_id);
CREATE INDEX outbox_ready ON sheet_outbox(due_at,lease_until,group_id) WHERE uncertain=0;
CREATE INDEX poll_deadline ON polls(group_id,julianday(json_extract(body,'$.voteCutoffAt'))) WHERE json_extract(body,'$.state')='open';
