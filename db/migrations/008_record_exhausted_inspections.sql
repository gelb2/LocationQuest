BEGIN;

ALTER TABLE evidence_files DROP CONSTRAINT evidence_files_inspection_state_check;
ALTER TABLE evidence_files ADD CONSTRAINT evidence_files_inspection_state_check
  CHECK (inspection_state IN ('queued', 'ready', 'bad_file', 'inspection_failed'));

UPDATE evidence_files file SET inspection_state = 'inspection_failed'
WHERE file.inspection_state = 'queued' AND EXISTS (
  SELECT 1 FROM evidence_jobs job
  WHERE job.submission_id = file.submission_id AND job.kind = 'inspect' AND job.state = 'failed'
);

CREATE FUNCTION mark_exhausted_evidence_inspection()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE evidence_files SET inspection_state = 'inspection_failed'
  WHERE submission_id = NEW.submission_id AND inspection_state = 'queued';
  RETURN NULL;
END;
$$;

CREATE TRIGGER mark_exhausted_evidence_inspection
AFTER UPDATE OF state ON evidence_jobs
FOR EACH ROW
WHEN (OLD.state <> 'failed' AND NEW.state = 'failed' AND NEW.kind = 'inspect')
EXECUTE FUNCTION mark_exhausted_evidence_inspection();

COMMIT;
