BEGIN;

CREATE OR REPLACE FUNCTION issue_next_quest(p_account uuid, p_run uuid, p_key text)
RETURNS TABLE (outcome text, issue_id uuid) LANGUAGE plpgsql AS $$
DECLARE
  v_participation program_participations%ROWTYPE;
  v_request quest_start_requests%ROWTYPE;
  v_open quest_issues%ROWTYPE;
  v_definition quest_definitions%ROWTYPE;
  v_copy text;
  v_now timestamptz;
  v_receipt uuid;
  v_outcome text;
  v_digest bytea := sha256(convert_to(p_run::text, 'UTF8'));
BEGIN
  IF p_run IS NULL OR p_key IS NULL OR length(p_key) NOT BETWEEN 1 AND 128 THEN
    RETURN QUERY SELECT 'invalid_request'::text, NULL::uuid;
    RETURN;
  END IF;

  -- A committed request has an immutable issue pointer and needs no writer lock.
  SELECT request.* INTO v_request
  FROM quest_start_requests request
  JOIN program_participations participant USING (participation_id)
  JOIN course_runs run ON run.program_id = participant.program_id
  WHERE participant.account_id = p_account AND run.run_id = p_run AND request.request_key = p_key;
  IF FOUND THEN
    RETURN QUERY SELECT
      CASE WHEN v_request.request_digest = v_digest THEN 'replay' ELSE 'idempotency_conflict' END,
      CASE WHEN v_request.request_digest = v_digest THEN v_request.issue_id END;
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock_shared(710113628);
  SELECT participant.* INTO v_participation
  FROM program_participations participant JOIN course_runs run USING (program_id)
  WHERE participant.account_id = p_account AND run.run_id = p_run
  FOR UPDATE OF participant;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid;
    RETURN;
  END IF;

  -- Another request may have committed while this transaction waited.
  SELECT request.* INTO v_request FROM quest_start_requests request
  WHERE request.participation_id = v_participation.participation_id AND request.request_key = p_key;
  IF FOUND THEN
    IF v_request.request_digest <> v_digest THEN
      RETURN QUERY SELECT 'idempotency_conflict'::text, NULL::uuid;
    ELSE
      RETURN QUERY SELECT 'replay'::text, v_request.issue_id;
    END IF;
    RETURN;
  END IF;

  SELECT issued.* INTO v_open FROM quest_issues issued
  WHERE issued.participation_id = v_participation.participation_id
    AND issued.state IN ('issued', 'in_review', 'needs_resubmission')
  FOR UPDATE;
  v_now := clock_timestamp();
  IF v_open.issue_id IS NOT NULL AND v_open.state <> 'in_review' AND v_open.deadline_at < v_now THEN
    UPDATE quest_issues issued SET state = 'expired', state_version = state_version + 1
    WHERE issued.issue_id = v_open.issue_id;
    v_open.issue_id := NULL;
  END IF;

  IF v_open.issue_id IS NOT NULL THEN
    v_receipt := v_open.issue_id;
    v_outcome := 'open';
  ELSE
    -- Fixed courses preserve order. Inapplicable definitions remain candidates for
    -- a later request when their place or observation becomes eligible again.
    SELECT definition.* INTO v_definition
    FROM course_slots slot
    JOIN quest_definitions definition USING (definition_id)
    JOIN places place ON place.place_id = definition.place_id
    LEFT JOIN place_observations observation ON observation.observation_id = definition.observation_id
    LEFT JOIN place_items item ON item.item_id = definition.item_id
    LEFT JOIN quest_identity_aliases chosen_alias ON chosen_alias.alias_id = definition.quest_identity_id
    WHERE slot.run_id = p_run
      AND place.status = 'active' AND place.current_public_version_id = definition.place_version_id
      AND (definition.item_id IS NULL OR (
        item.active AND observation.observed_at <= v_now AND observation.valid_until > v_now
      ))
      AND NOT EXISTS (
        SELECT 1 FROM quest_issues issued
        LEFT JOIN quest_identity_aliases issued_alias ON issued_alias.alias_id = issued.quest_identity_id
        WHERE issued.participation_id = v_participation.participation_id
          AND coalesce(issued_alias.canonical_id, issued.quest_identity_id)
              = coalesce(chosen_alias.canonical_id, definition.quest_identity_id)
      )
    ORDER BY slot.position LIMIT 1
    FOR SHARE OF place;

    IF NOT FOUND THEN
      RETURN QUERY SELECT 'no_candidate'::text, NULL::uuid;
      RETURN;
    END IF;

    SELECT body INTO STRICT v_copy FROM quest_copy_variants WHERE copy_id = v_definition.copy_id;
    v_now := clock_timestamp();
    INSERT INTO quest_issues AS issued (
      program_id, participation_id, run_id, quest_identity_id, definition_id, published_copy, started_at, deadline_at
    ) VALUES (
      v_participation.program_id, v_participation.participation_id, p_run,
      v_definition.quest_identity_id, v_definition.definition_id, v_copy, v_now,
      v_now + v_definition.duration_seconds * INTERVAL '1 second'
    ) RETURNING issued.issue_id INTO v_receipt;
    v_outcome := 'issued';
  END IF;

  INSERT INTO quest_start_requests VALUES (v_participation.participation_id, p_key, v_digest, v_receipt);
  RETURN QUERY SELECT v_outcome, v_receipt;
END;
$$;

CREATE OR REPLACE FUNCTION review_evidence(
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
  SELECT q.* INTO v_review FROM quest_reviews q
  WHERE reviewer_id = p_reviewer AND submission_id = p_submission AND request_key = p_key;
  IF NOT FOUND THEN
    SELECT issue.* INTO v_issue FROM quest_issues issue
    JOIN quest_submissions s ON s.issue_id = issue.issue_id WHERE s.submission_id = p_submission
    FOR UPDATE OF issue;
    IF NOT FOUND THEN
      RETURN QUERY SELECT 'not_found'::text, NULL::uuid;
      RETURN;
    END IF;

    SELECT q.* INTO v_review FROM quest_reviews q
    WHERE reviewer_id = p_reviewer AND submission_id = p_submission AND request_key = p_key;
  END IF;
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

CREATE OR REPLACE FUNCTION claim_test_reward(p_account uuid, p_award uuid)
RETURNS TABLE (outcome text, points integer, claimed_at timestamptz) LANGUAGE plpgsql AS $$
DECLARE
  v_amount integer;
  v_claimed_at timestamptz;
BEGIN
  SELECT award.amount, claim.claimed_at INTO v_amount, v_claimed_at
  FROM test_reward_awards award
  JOIN program_participations participant USING (participation_id)
  JOIN test_reward_claims claim USING (award_id)
  WHERE award.award_id = p_award AND participant.account_id = p_account;
  IF FOUND THEN
    RETURN QUERY SELECT 'replay'::text, v_amount, v_claimed_at;
    RETURN;
  END IF;

  SELECT award.amount INTO v_amount FROM test_reward_awards award
  JOIN program_participations participant USING (participation_id)
  WHERE award.award_id = p_award AND participant.account_id = p_account
  FOR UPDATE OF award;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::integer, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT claim.claimed_at INTO v_claimed_at FROM test_reward_claims claim WHERE claim.award_id = p_award;
  IF FOUND THEN
    RETURN QUERY SELECT 'replay'::text, v_amount, v_claimed_at;
  ELSE
    INSERT INTO test_reward_claims AS claim (award_id) VALUES (p_award)
    RETURNING claim.claimed_at INTO v_claimed_at;
    RETURN QUERY SELECT 'claimed'::text, v_amount, v_claimed_at;
  END IF;
END;
$$;

COMMIT;
