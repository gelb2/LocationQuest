BEGIN;

CREATE TABLE capture_sessions (
  capture_session_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL REFERENCES quest_issues,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at >= created_at),
  object_key uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'consumed', 'expired')),
  UNIQUE (issue_id, capture_session_id)
);
CREATE UNIQUE INDEX capture_sessions_one_open ON capture_sessions (issue_id) WHERE state = 'open';

CREATE TABLE capture_requests (
  issue_id uuid NOT NULL,
  request_key text NOT NULL CHECK (length(request_key) BETWEEN 1 AND 128),
  capture_session_id uuid NOT NULL,
  PRIMARY KEY (issue_id, request_key),
  FOREIGN KEY (issue_id, capture_session_id) REFERENCES capture_sessions (issue_id, capture_session_id)
);

CREATE TABLE quest_submissions (
  submission_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL,
  capture_session_id uuid NOT NULL UNIQUE,
  attempt_no integer NOT NULL CHECK (attempt_no > 0),
  request_key text NOT NULL CHECK (length(request_key) BETWEEN 1 AND 128),
  request_digest bytea NOT NULL CHECK (octet_length(request_digest) = 32),
  accepted_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'failed', 'needs_resubmission')),
  FOREIGN KEY (issue_id, capture_session_id) REFERENCES capture_sessions (issue_id, capture_session_id),
  UNIQUE (issue_id, attempt_no),
  UNIQUE (issue_id, request_key),
  UNIQUE (issue_id, submission_id)
);

CREATE TABLE evidence_files (
  file_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL UNIQUE REFERENCES quest_submissions,
  object_key uuid NOT NULL,
  object_version text NOT NULL CHECK (length(object_version) BETWEEN 1 AND 256),
  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),
  byte_count integer NOT NULL CHECK (byte_count BETWEEN 1 AND 5242880),
  media_type text NOT NULL CHECK (media_type IN ('image/jpeg', 'image/png', 'image/webp')),
  inspection_state text NOT NULL DEFAULT 'queued' CHECK (inspection_state IN ('queued', 'ready', 'bad_file')),
  UNIQUE (object_key, object_version)
);

CREATE TABLE evidence_jobs (
  job_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES quest_submissions,
  kind text NOT NULL DEFAULT 'inspect' CHECK (kind = 'inspect'),
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'leased', 'done', 'failed')),
  attempt integer NOT NULL DEFAULT 0 CHECK (attempt >= 0),
  scheduled_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_until timestamptz,
  error_code text,
  CHECK ((state = 'leased') = (lease_until IS NOT NULL)),
  UNIQUE (submission_id, kind)
);

CREATE INDEX evidence_jobs_schedule ON evidence_jobs (scheduled_at, job_id) WHERE state = 'queued';
CREATE INDEX evidence_jobs_expired_lease ON evidence_jobs (lease_until, job_id) WHERE state = 'leased';

CREATE TABLE quest_events (
  issue_id uuid NOT NULL REFERENCES quest_issues,
  state_version integer NOT NULL CHECK (state_version > 1),
  previous_state text NOT NULL,
  new_state text NOT NULL,
  actor_id uuid NOT NULL REFERENCES accounts,
  recorded_at timestamptz NOT NULL,
  PRIMARY KEY (issue_id, state_version)
);

CREATE FUNCTION open_capture(p_account uuid, p_issue uuid, p_request text)
RETURNS TABLE (outcome text, session_id uuid, session_expires_at timestamptz, upload_object uuid)
LANGUAGE plpgsql AS $$
DECLARE
  v_issue quest_issues%ROWTYPE;
  v_session capture_sessions%ROWTYPE;
  v_now timestamptz;
  v_outcome text;
BEGIN
  IF p_request IS NULL OR length(p_request) NOT BETWEEN 1 AND 128 THEN
    RETURN QUERY SELECT 'invalid_request'::text, NULL::uuid, NULL::timestamptz, NULL::uuid;
    RETURN;
  END IF;
  SELECT issue.* INTO v_issue FROM quest_issues issue
  JOIN program_participations participant USING (participation_id)
  WHERE issue.issue_id = p_issue AND participant.account_id = p_account
  FOR UPDATE OF issue;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::timestamptz, NULL::uuid;
    RETURN;
  END IF;
  v_now := clock_timestamp();
  SELECT session.* INTO v_session
  FROM capture_sessions session JOIN capture_requests request USING (issue_id, capture_session_id)
  WHERE request.issue_id = p_issue AND request.request_key = p_request;
  IF v_session.capture_session_id IS NOT NULL THEN
    RETURN QUERY SELECT 'replay'::text, v_session.capture_session_id, v_session.expires_at,
      CASE WHEN v_session.state = 'open' AND v_session.expires_at >= v_now AND v_issue.state IN ('issued', 'needs_resubmission')
           THEN v_session.object_key END;
    RETURN;
  END IF;
  IF v_issue.state NOT IN ('issued', 'needs_resubmission') OR v_issue.deadline_at < v_now THEN
    RETURN QUERY SELECT (CASE WHEN v_issue.deadline_at < v_now THEN 'deadline_passed' ELSE 'state_changed' END),
      NULL::uuid, NULL::timestamptz, NULL::uuid;
    RETURN;
  END IF;
  UPDATE capture_sessions SET state = 'expired'
  WHERE issue_id = p_issue AND state = 'open' AND expires_at < v_now;
  SELECT session.* INTO v_session FROM capture_sessions session
  WHERE session.issue_id = p_issue AND session.state = 'open';
  IF FOUND THEN
    v_outcome := 'open';
  ELSE
    INSERT INTO capture_sessions (issue_id, created_at, expires_at)
    VALUES (p_issue, v_now, least(v_issue.deadline_at, v_now + INTERVAL '120 seconds')) RETURNING * INTO v_session;
    v_outcome := 'issued';
  END IF;
  INSERT INTO capture_requests VALUES (p_issue, p_request, v_session.capture_session_id);
  RETURN QUERY SELECT v_outcome, v_session.capture_session_id, v_session.expires_at, v_session.object_key;
END;
$$;

CREATE FUNCTION finalize_evidence(
  p_account uuid, p_issue uuid, p_session uuid, p_request text, p_digest bytea,
  p_object uuid, p_version text, p_sha bytea, p_bytes integer, p_type text
)
RETURNS TABLE (outcome text, receipt_id uuid, receipt_at timestamptz) LANGUAGE plpgsql AS $$
DECLARE
  v_issue quest_issues%ROWTYPE;
  v_session capture_sessions%ROWTYPE;
  v_submission quest_submissions%ROWTYPE;
  v_now timestamptz;
BEGIN
  IF p_request IS NULL OR length(p_request) NOT BETWEEN 1 AND 128 OR p_digest IS NULL OR octet_length(p_digest) <> 32 THEN
    RETURN QUERY SELECT 'invalid_request'::text, NULL::uuid, NULL::timestamptz;
    RETURN;
  END IF;
  SELECT issue.* INTO v_issue FROM quest_issues issue
  JOIN program_participations participant USING (participation_id)
  WHERE issue.issue_id = p_issue AND participant.account_id = p_account
  FOR UPDATE OF issue;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::timestamptz;
    RETURN;
  END IF;
  SELECT submission.* INTO v_submission FROM quest_submissions submission
  WHERE submission.issue_id = p_issue AND submission.request_key = p_request;
  IF FOUND THEN
    IF v_submission.request_digest = p_digest AND v_submission.capture_session_id = p_session THEN
      RETURN QUERY SELECT 'replay'::text, v_submission.submission_id, v_submission.accepted_at;
    ELSE
      RETURN QUERY SELECT 'idempotency_conflict'::text, NULL::uuid, NULL::timestamptz;
    END IF;
    RETURN;
  END IF;

  SELECT session.* INTO v_session FROM capture_sessions session
  WHERE session.capture_session_id = p_session AND session.issue_id = p_issue FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::timestamptz;
    RETURN;
  END IF;
  v_now := clock_timestamp();
  IF v_issue.deadline_at < v_now THEN
    RETURN QUERY SELECT 'deadline_passed'::text, NULL::uuid, NULL::timestamptz;
  ELSIF v_issue.state NOT IN ('issued', 'needs_resubmission') THEN
    RETURN QUERY SELECT 'state_changed'::text, NULL::uuid, NULL::timestamptz;
  ELSIF v_session.state <> 'open' OR v_session.expires_at < v_now THEN
    RETURN QUERY SELECT 'capture_expired'::text, NULL::uuid, NULL::timestamptz;
  ELSIF p_object IS DISTINCT FROM v_session.object_key OR p_version IS NULL OR p_sha IS NULL OR p_bytes IS NULL OR p_type IS NULL THEN
    RETURN QUERY SELECT 'upload_not_ready'::text, NULL::uuid, NULL::timestamptz;
  ELSE
    INSERT INTO quest_submissions (issue_id, capture_session_id, attempt_no, request_key, request_digest, accepted_at)
    SELECT p_issue, p_session, coalesce(max(attempt_no), 0) + 1, p_request, p_digest, v_now
    FROM quest_submissions WHERE issue_id = p_issue
    RETURNING * INTO v_submission;
    INSERT INTO evidence_files (submission_id, object_key, object_version, sha256, byte_count, media_type)
    VALUES (v_submission.submission_id, p_object, p_version, p_sha, p_bytes, p_type);
    INSERT INTO evidence_jobs (submission_id) VALUES (v_submission.submission_id);
    UPDATE capture_sessions SET state = 'consumed' WHERE capture_session_id = p_session;
    UPDATE quest_issues SET state = 'in_review', state_version = state_version + 1 WHERE issue_id = p_issue;
    INSERT INTO quest_events VALUES (p_issue, v_issue.state_version + 1, v_issue.state, 'in_review', p_account, v_now);
    RETURN QUERY SELECT 'accepted'::text, v_submission.submission_id, v_submission.accepted_at;
  END IF;
END;
$$;

COMMIT;
