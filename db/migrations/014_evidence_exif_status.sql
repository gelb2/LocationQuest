ALTER TABLE evidence_files ADD COLUMN exif_status text
  CHECK (exif_status IN ('present', 'absent', 'unreadable', 'not_applicable'));

CREATE FUNCTION finish_evidence_job(p_job uuid, p_token uuid, p_result text, p_preview text, p_exif_status text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  v_job evidence_jobs%ROWTYPE;
BEGIN
  IF p_result NOT IN ('ready', 'bad_file', 'retry') OR p_result IS NULL
     OR (p_result = 'ready') <> (p_preview IS NOT NULL)
     OR (p_exif_status IS NOT NULL AND p_exif_status NOT IN ('present', 'absent', 'unreadable', 'not_applicable'))
     OR (p_result = 'retry' AND p_exif_status IS NOT NULL) THEN
    RAISE EXCEPTION 'Invalid inspection result';
  END IF;
  SELECT * INTO v_job FROM evidence_jobs
  WHERE job_id = p_job AND lease_token = p_token AND state = 'leased' FOR UPDATE;
  IF NOT FOUND OR v_job.lease_until <= clock_timestamp() THEN RETURN false; END IF;
  UPDATE evidence_jobs SET
    state = CASE WHEN p_result <> 'retry' THEN 'done' WHEN v_job.attempt < 4 THEN 'queued' ELSE 'failed' END,
    lease_token = NULL, lease_until = NULL,
    error_code = CASE WHEN p_result = 'retry' THEN 'retryable_io' END,
    scheduled_at = clock_timestamp() + make_interval(secs => 10 * v_job.attempt)
  WHERE job_id = p_job;

  IF p_result <> 'retry' THEN
    UPDATE evidence_files SET inspection_state = p_result, preview_version = p_preview, exif_status = p_exif_status
    WHERE submission_id = v_job.submission_id;
  END IF;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION finish_evidence_job(p_job uuid, p_token uuid, p_result text, p_preview text)
RETURNS boolean LANGUAGE sql AS $$
  SELECT finish_evidence_job(p_job, p_token, p_result, p_preview, NULL::text)
$$;
