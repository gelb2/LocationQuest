-- Each scheduled run of a job, what it did and how it ended, and operators sending a photo inspection back after its retries ran
-- out. Rules: OPERATOR-SECURITY-CANON.md#예약-작업-기록

CREATE TABLE job_runs (
  run_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job text NOT NULL CHECK (job = 'evidence'),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'succeeded', 'partial', 'failed')),
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_until timestamptz NOT NULL,
  finished_at timestamptz,
  processed integer CHECK (processed >= 0),
  failed integer CHECK (failed >= 0),
  counts jsonb CHECK (jsonb_typeof(counts) = 'object'),
  error_code text CHECK (error_code ~ '^[A-Za-z0-9_]{1,64}$'),
  deployment text CHECK (char_length(deployment) BETWEEN 1 AND 64),
  CHECK ((status = 'running') = (finished_at IS NULL))
);
CREATE UNIQUE INDEX job_runs_one_running ON job_runs (job) WHERE status = 'running';
CREATE INDEX job_runs_recent ON job_runs (job, started_at DESC);

-- A run starts only while no other run of the job holds a live lease. A run whose lease ran out was stopped before it could
-- write its end, so it is closed as failed first. Runs older than 90 days go.
CREATE FUNCTION begin_job_run(p_job text, p_deployment text, p_seconds integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_run uuid;
BEGIN
  IF p_job IS DISTINCT FROM 'evidence' OR p_seconds IS NULL OR p_seconds NOT BETWEEN 10 AND 900 THEN RAISE EXCEPTION 'Invalid job run'; END IF;
  UPDATE public.job_runs SET status = 'failed', finished_at = clock_timestamp(), error_code = 'lease_expired'
  WHERE job = p_job AND status = 'running' AND lease_until <= clock_timestamp();
  DELETE FROM public.job_runs WHERE run_id IN (
    SELECT run_id FROM public.job_runs WHERE job = p_job AND started_at < clock_timestamp() - interval '90 days' AND status <> 'running' LIMIT 100);
  INSERT INTO public.job_runs (job, lease_until, deployment)
  VALUES (p_job, clock_timestamp() + make_interval(secs => p_seconds), nullif(left(p_deployment, 64), ''))
  ON CONFLICT (job) WHERE status = 'running' DO NOTHING RETURNING run_id INTO v_run;
  RETURN v_run;
END;
$$;

CREATE FUNCTION finish_job_run(p_run uuid, p_status text, p_processed integer, p_failed integer, p_counts jsonb, p_error text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH done AS (
    UPDATE public.job_runs SET status = p_status, finished_at = clock_timestamp(), processed = p_processed, failed = p_failed,
      counts = p_counts, error_code = p_error
    WHERE run_id = p_run AND status = 'running' AND p_status IN ('succeeded', 'partial', 'failed') RETURNING 1
  ) SELECT EXISTS (SELECT 1 FROM done)
$$;

CREATE TABLE evidence_job_retries (
  job_id uuid NOT NULL REFERENCES evidence_jobs,
  actor_id uuid NOT NULL REFERENCES accounts,
  request_key text NOT NULL CHECK (char_length(request_key) BETWEEN 1 AND 128),
  retried_at timestamptz NOT NULL,
  PRIMARY KEY (actor_id, request_key)
);
CREATE INDEX evidence_job_retries_job ON evidence_job_retries (job_id, retried_at);

-- A photo reviewer sends a photo whose inspection used up its tries back to the queue with four new tries. Only a photo still
-- waiting for a decision and not removed by its owner goes back. The same key gives the same answer; a second reviewer finds it
-- already queued.
CREATE FUNCTION retry_evidence_inspection(p_actor uuid, p_submission uuid, p_key text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_job record;
  v_done uuid;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'quest_reviewer' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_key IS NULL OR char_length(p_key) NOT BETWEEN 1 AND 128 THEN RETURN 'invalid'; END IF;
  SELECT job.job_id, job.state, file.inspection_state, photo.status INTO v_job FROM public.evidence_jobs job
  JOIN public.evidence_files file USING (submission_id) JOIN public.quest_submissions photo USING (submission_id)
  WHERE job.submission_id = p_submission AND job.kind = 'inspect' FOR UPDATE OF job;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  -- Read after the lock, so a request sent twice at once finds the first one's record.
  SELECT job_id INTO v_done FROM public.evidence_job_retries WHERE actor_id = p_actor AND request_key = p_key;
  IF FOUND THEN RETURN CASE WHEN v_done = v_job.job_id THEN 'replay' ELSE 'idempotency_conflict' END; END IF;
  IF v_job.state <> 'failed' OR v_job.inspection_state <> 'inspection_failed' OR v_job.status <> 'pending' THEN RETURN 'state_changed'; END IF;
  UPDATE public.evidence_jobs SET state = 'queued', attempt = 0, scheduled_at = clock_timestamp(), error_code = NULL WHERE job_id = v_job.job_id;
  UPDATE public.evidence_files SET inspection_state = 'queued' WHERE submission_id = p_submission;
  INSERT INTO public.evidence_job_retries VALUES (v_job.job_id, p_actor, p_key, clock_timestamp());
  RETURN 'queued';
END;
$$;
REVOKE EXECUTE ON FUNCTION begin_job_run(text,text,integer), finish_job_run(uuid,text,integer,integer,jsonb,text),
  retry_evidence_inspection(uuid,uuid,text) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (44);
