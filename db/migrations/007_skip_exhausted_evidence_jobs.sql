BEGIN;

CREATE OR REPLACE FUNCTION take_evidence_job()
RETURNS TABLE (job_id uuid, lease_token uuid, object_key uuid, object_version text, byte_count integer)
LANGUAGE sql AS $$
  WITH now_at AS MATERIALIZED (SELECT clock_timestamp() AS at),
  exhausted AS (
    SELECT job.job_id FROM evidence_jobs job CROSS JOIN now_at
    WHERE job.attempt >= 4 AND
      ((job.state = 'queued' AND job.scheduled_at <= now_at.at)
        OR (job.state = 'leased' AND job.lease_until <= now_at.at))
    ORDER BY job.scheduled_at, job.job_id LIMIT 1 FOR UPDATE OF job SKIP LOCKED
  ), retired AS (
    -- Retiring an exhausted job does not consume the next lease.
    UPDATE evidence_jobs job
    SET state = 'failed', lease_until = NULL, lease_token = NULL, error_code = 'attempt_limit'
    FROM exhausted WHERE job.job_id = exhausted.job_id
  ), picked AS (
    SELECT job.job_id FROM evidence_jobs job CROSS JOIN now_at
    WHERE job.attempt < 4 AND
      ((job.state = 'queued' AND job.scheduled_at <= now_at.at)
        OR (job.state = 'leased' AND job.lease_until <= now_at.at))
    ORDER BY job.scheduled_at, job.job_id LIMIT 1 FOR UPDATE OF job SKIP LOCKED
  ), leased AS (
    UPDATE evidence_jobs job
    SET state = 'leased', attempt = job.attempt + 1,
        lease_until = now_at.at + INTERVAL '90 seconds',
        lease_token = gen_random_uuid(), error_code = NULL
    FROM picked, now_at
    WHERE job.job_id = picked.job_id
    RETURNING job.job_id, job.lease_token, job.submission_id
  )
  SELECT leased.job_id, leased.lease_token, f.object_key, f.object_version, f.byte_count
  FROM leased JOIN evidence_files f ON f.submission_id = leased.submission_id
$$;

COMMIT;
