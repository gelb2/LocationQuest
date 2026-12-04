BEGIN;

ALTER TABLE evidence_jobs ADD COLUMN lease_token uuid;
ALTER TABLE evidence_jobs ADD CHECK ((state = 'leased') = (lease_token IS NOT NULL));
ALTER TABLE evidence_files ADD COLUMN preview_version text;
ALTER TABLE evidence_files ADD CHECK ((inspection_state = 'ready') = (preview_version IS NOT NULL));

CREATE TABLE quest_reviews (
  review_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL,
  submission_id uuid NOT NULL,
  reviewer_id uuid NOT NULL REFERENCES accounts,
  request_key text NOT NULL CHECK (length(request_key) BETWEEN 1 AND 128),
  state_version integer NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'failed', 'needs_resubmission')),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 600),
  reviewed_at timestamptz NOT NULL,
  FOREIGN KEY (issue_id, submission_id) REFERENCES quest_submissions (issue_id, submission_id),
  UNIQUE (issue_id, state_version),
  UNIQUE (reviewer_id, submission_id, request_key)
);

CREATE TABLE test_reward_awards (
  award_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL UNIQUE,
  participation_id uuid NOT NULL,
  amount integer NOT NULL DEFAULT 10 CHECK (amount BETWEEN 1 AND 1000),
  FOREIGN KEY (participation_id, issue_id) REFERENCES quest_issues (participation_id, issue_id)
);

CREATE TABLE test_reward_claims (
  award_id uuid PRIMARY KEY REFERENCES test_reward_awards,
  claimed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE FUNCTION take_evidence_job()
RETURNS TABLE (job_id uuid, lease_token uuid, object_key uuid, object_version text, byte_count integer)
LANGUAGE sql AS $$
  WITH now_at AS MATERIALIZED (SELECT clock_timestamp() AS at),
  picked AS (
    SELECT job.job_id FROM evidence_jobs job CROSS JOIN now_at
    WHERE (job.state = 'queued' AND job.scheduled_at <= now_at.at)
       OR (job.state = 'leased' AND job.lease_until <= now_at.at)
    ORDER BY job.scheduled_at, job.job_id LIMIT 1 FOR UPDATE OF job SKIP LOCKED
  ), leased AS (
    UPDATE evidence_jobs j
    SET state = CASE WHEN j.attempt < 4 THEN 'leased' ELSE 'failed' END,
        attempt = CASE WHEN j.attempt < 4 THEN j.attempt + 1 ELSE j.attempt END,
        lease_until = CASE WHEN j.attempt < 4 THEN now_at.at + INTERVAL '90 seconds' END,
        lease_token = CASE WHEN j.attempt < 4 THEN gen_random_uuid() END,
        error_code = CASE WHEN j.attempt >= 4 THEN 'attempt_limit' END
    FROM picked, now_at
    WHERE j.job_id = picked.job_id
    RETURNING j.job_id, j.lease_token, j.submission_id
  )
  SELECT leased.job_id, leased.lease_token, f.object_key, f.object_version, f.byte_count
  FROM leased JOIN evidence_files f ON f.submission_id = leased.submission_id
  WHERE leased.lease_token IS NOT NULL
$$;

CREATE FUNCTION finish_evidence_job(p_job uuid, p_token uuid, p_result text, p_preview text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  v_job evidence_jobs%ROWTYPE;
BEGIN
  IF p_result NOT IN ('ready', 'bad_file', 'retry') OR p_result IS NULL
     OR (p_result = 'ready') <> (p_preview IS NOT NULL) THEN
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
    UPDATE evidence_files SET inspection_state = p_result, preview_version = p_preview
    WHERE submission_id = v_job.submission_id;
  END IF;
  RETURN true;
END;
$$;

CREATE FUNCTION review_evidence(
  p_reviewer uuid, p_submission uuid, p_state_version integer, p_decision text, p_reason text, p_key text
)
RETURNS TABLE (outcome text, review_id uuid) LANGUAGE plpgsql AS $$
DECLARE
  v_issue quest_issues%ROWTYPE;
  v_submission quest_submissions%ROWTYPE;
  v_review quest_reviews%ROWTYPE;
  v_now timestamptz;
  v_inspection text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM account_roles WHERE account_id = p_reviewer AND role = 'quest_reviewer') THEN
    RETURN QUERY SELECT 'forbidden'::text, NULL::uuid;
    RETURN;
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approved', 'failed', 'needs_resubmission') OR
     p_key IS NULL OR length(p_key) NOT BETWEEN 1 AND 128 OR
     p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 600 THEN
    RETURN QUERY SELECT 'invalid_request'::text, NULL::uuid;
    RETURN;
  END IF;
  SELECT issue.* INTO v_issue FROM quest_issues issue
  JOIN quest_submissions s ON s.issue_id = issue.issue_id WHERE s.submission_id = p_submission
  FOR UPDATE OF issue;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid;
    RETURN;
  END IF;
  SELECT q.* INTO v_review FROM quest_reviews q
  WHERE reviewer_id = p_reviewer AND submission_id = p_submission AND request_key = p_key;
  IF FOUND THEN
    IF v_review.state_version = p_state_version + 1 AND v_review.decision = p_decision AND v_review.reason = p_reason THEN
      RETURN QUERY SELECT 'replay'::text, v_review.review_id;
    ELSE
      RETURN QUERY SELECT 'idempotency_conflict'::text, NULL::uuid;
    END IF;
    RETURN;
  END IF;

  SELECT * INTO v_submission FROM quest_submissions WHERE submission_id = p_submission FOR UPDATE;
  SELECT inspection_state INTO v_inspection FROM evidence_files WHERE submission_id = p_submission;
  v_now := clock_timestamp();
  IF v_issue.state_version IS DISTINCT FROM p_state_version OR v_issue.state <> 'in_review' OR v_submission.status <> 'pending' THEN
    RETURN QUERY SELECT 'state_changed'::text, NULL::uuid;
  ELSIF v_inspection IS NULL OR v_inspection = 'queued' OR (p_decision = 'approved' AND v_inspection <> 'ready') THEN
    RETURN QUERY SELECT 'inspection_required'::text, NULL::uuid;
  ELSIF p_decision = 'needs_resubmission' AND v_issue.deadline_at < v_now THEN
    RETURN QUERY SELECT 'deadline_passed'::text, NULL::uuid;
  ELSE
    INSERT INTO quest_reviews (issue_id, submission_id, reviewer_id, request_key, state_version, decision, reason, reviewed_at)
    VALUES (v_issue.issue_id, p_submission, p_reviewer, p_key, p_state_version + 1, p_decision, p_reason, v_now)
    RETURNING * INTO v_review;
    UPDATE quest_submissions SET status = p_decision WHERE submission_id = p_submission;
    UPDATE quest_issues SET state = p_decision, state_version = p_state_version + 1 WHERE issue_id = v_issue.issue_id;
    INSERT INTO quest_events VALUES (v_issue.issue_id, p_state_version + 1, v_issue.state, p_decision, p_reviewer, v_now);
    IF p_decision = 'approved' THEN
      INSERT INTO test_reward_awards (issue_id, participation_id) VALUES (v_issue.issue_id, v_issue.participation_id);
    END IF;
    RETURN QUERY SELECT 'reviewed'::text, v_review.review_id;
  END IF;
END;
$$;

CREATE FUNCTION claim_test_reward(p_account uuid, p_award uuid)
RETURNS TABLE (outcome text, points integer, claimed_at timestamptz) LANGUAGE plpgsql AS $$
DECLARE
  v_award test_reward_awards%ROWTYPE;
  v_claim test_reward_claims%ROWTYPE;
BEGIN
  SELECT award.* INTO v_award FROM test_reward_awards award
  JOIN program_participations participant USING (participation_id)
  WHERE award.award_id = p_award AND participant.account_id = p_account
  FOR UPDATE OF award;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::integer, NULL::timestamptz;
    RETURN;
  END IF;
  SELECT claim.* INTO v_claim FROM test_reward_claims claim WHERE claim.award_id = p_award;
  IF FOUND THEN
    RETURN QUERY SELECT 'replay'::text, v_award.amount, v_claim.claimed_at;
  ELSE
    INSERT INTO test_reward_claims (award_id) VALUES (p_award) RETURNING * INTO v_claim;
    RETURN QUERY SELECT 'claimed'::text, v_award.amount, v_claim.claimed_at;
  END IF;
END;
$$;

COMMIT;
