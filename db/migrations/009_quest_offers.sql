BEGIN;

-- Existing reviewer text predates the participant-facing field.
ALTER TABLE quest_reviews ADD COLUMN participant_reason_visible boolean NOT NULL DEFAULT false;
ALTER TABLE quest_reviews ALTER COLUMN participant_reason_visible SET DEFAULT true;

CREATE FUNCTION next_quest_offer(p_participation uuid, p_run uuid, p_now timestamptz)
RETURNS TABLE (
  definition_id uuid, quest_identity_id uuid, item_id uuid, observation_id uuid,
  action text, place_name text, entrance_label text, duration_seconds integer, offer_digest bytea
)
LANGUAGE sql STABLE AS $$
  SELECT definition.definition_id, definition.quest_identity_id, definition.item_id, definition.observation_id,
         copy.body, version.name, entrance.label, definition.duration_seconds,
         sha256(convert_to(jsonb_build_array(
           run.course_version, definition.definition_id, definition.quest_identity_id,
           definition.place_version_id, version.name, definition.entrance_id, entrance.label,
           entrance.latitude, entrance.longitude, definition.copy_id, copy.body,
           definition.duration_seconds, definition.evidence_policy_version,
           definition.item_id, definition.observation_id, coalesce(observation.item_name, item.name), observation.value_krw,
           observation.unit, extract(epoch FROM observation.observed_at), extract(epoch FROM observation.valid_until)
         )::text, 'UTF8'))
  FROM course_slots slot
  JOIN course_runs run USING (run_id)
  JOIN quest_definitions definition USING (definition_id)
  JOIN places place ON place.place_id = definition.place_id
  JOIN place_versions version ON version.place_version_id = definition.place_version_id
  JOIN place_entrance_versions entrance ON entrance.place_version_id = definition.place_version_id
    AND entrance.entrance_id = definition.entrance_id
  JOIN quest_copy_variants copy ON copy.copy_id = definition.copy_id
  LEFT JOIN place_observations observation ON observation.observation_id = definition.observation_id
  LEFT JOIN place_items item ON item.item_id = definition.item_id
  LEFT JOIN quest_identity_aliases chosen_alias ON chosen_alias.alias_id = definition.quest_identity_id
  WHERE slot.run_id = p_run
    AND place.status = 'active' AND place.current_public_version_id = definition.place_version_id
    AND (definition.item_id IS NULL OR (
      item.active AND observation.observed_at <= p_now AND observation.valid_until > p_now
    ))
    AND NOT EXISTS (
      SELECT 1 FROM quest_issues issued
      LEFT JOIN quest_identity_aliases prior_alias ON prior_alias.alias_id = issued.quest_identity_id
      WHERE issued.participation_id = p_participation
        AND coalesce(prior_alias.canonical_id, issued.quest_identity_id)
            = coalesce(chosen_alias.canonical_id, definition.quest_identity_id)
    )
  ORDER BY slot.position LIMIT 1
$$;

CREATE FUNCTION quest_offer_for_run(p_account uuid, p_run uuid)
RETURNS TABLE (
  issue_id uuid, action text, place_name text, entrance_label text, duration_seconds integer, offer_digest bytea
)
LANGUAGE sql STABLE AS $$
  WITH now_at AS MATERIALIZED (SELECT statement_timestamp() AS at)
  SELECT active.issue_id, offer.action, offer.place_name, offer.entrance_label, offer.duration_seconds, offer.offer_digest
  FROM program_participations participant JOIN course_runs run USING (program_id)
  CROSS JOIN now_at
  LEFT JOIN LATERAL (
    SELECT issue.issue_id FROM quest_issues issue
    WHERE issue.participation_id = participant.participation_id
      AND (issue.state = 'in_review'
        OR (issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at >= now_at.at))
  ) active ON TRUE
  LEFT JOIN LATERAL next_quest_offer(participant.participation_id, p_run, now_at.at) offer
    ON active.issue_id IS NULL
  WHERE participant.account_id = p_account AND run.run_id = p_run
$$;

CREATE FUNCTION issue_next_quest(p_account uuid, p_run uuid, p_key text, p_offer_digest bytea)
RETURNS TABLE (outcome text, issue_id uuid) LANGUAGE plpgsql AS $$
DECLARE
  v_participation program_participations%ROWTYPE;
  v_request quest_start_requests%ROWTYPE;
  v_open quest_issues%ROWTYPE;
  v_offer record;
  v_locked_definition uuid;
  v_now timestamptz;
  v_receipt uuid;
  v_outcome text;
  -- Existing server-side callers and their stored request keys retain their original digest.
  v_digest bytea := sha256(convert_to(
    CASE WHEN p_offer_digest IS NULL THEN p_run::text
         ELSE p_run::text || ':' || encode(p_offer_digest, 'hex') END, 'UTF8'));
BEGIN
  IF p_run IS NULL OR p_key IS NULL OR length(p_key) NOT BETWEEN 1 AND 128 OR
     (p_offer_digest IS NOT NULL AND octet_length(p_offer_digest) <> 32) THEN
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
    IF p_offer_digest IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM quest_start_requests request WHERE request.participation_id = v_participation.participation_id
        AND request.issue_id = v_open.issue_id AND request.request_digest = v_digest
    ) THEN
      RETURN QUERY SELECT 'offer_changed'::text, NULL::uuid;
      RETURN;
    END IF;
    v_receipt := v_open.issue_id;
    v_outcome := 'open';
  ELSE
    SELECT * INTO v_offer FROM next_quest_offer(v_participation.participation_id, p_run, v_now);
    IF NOT FOUND OR (p_offer_digest IS NOT NULL AND p_offer_digest <> v_offer.offer_digest) THEN
      RETURN QUERY SELECT (CASE WHEN p_offer_digest IS NULL THEN 'no_candidate' ELSE 'offer_changed' END), NULL::uuid;
      RETURN;
    END IF;
    v_locked_definition := v_offer.definition_id;

    -- Stabilize the displayed definition and its public place and item inputs until acceptance commits.
    PERFORM 1
    FROM course_slots slot JOIN course_runs run USING (run_id)
    JOIN quest_definitions definition USING (definition_id)
    JOIN places place ON place.place_id = definition.place_id
    JOIN place_versions version ON version.place_version_id = definition.place_version_id
    JOIN place_entrance_versions entrance ON entrance.place_version_id = definition.place_version_id
      AND entrance.entrance_id = definition.entrance_id
    JOIN quest_copy_variants copy ON copy.copy_id = definition.copy_id
    WHERE slot.run_id = p_run AND slot.definition_id = v_locked_definition
    FOR SHARE OF slot, run, definition, place, version, entrance, copy;
    IF v_offer.item_id IS NOT NULL THEN
      PERFORM 1 FROM place_items item JOIN place_observations observation USING (item_id)
      WHERE item.item_id = v_offer.item_id AND observation.observation_id = v_offer.observation_id
      FOR SHARE OF item, observation;
    END IF;

    v_now := clock_timestamp();
    SELECT * INTO v_offer FROM next_quest_offer(v_participation.participation_id, p_run, v_now);
    IF NOT FOUND OR v_offer.definition_id <> v_locked_definition
       OR (p_offer_digest IS NOT NULL AND p_offer_digest <> v_offer.offer_digest) THEN
      RETURN QUERY SELECT (CASE WHEN p_offer_digest IS NULL THEN 'no_candidate' ELSE 'offer_changed' END), NULL::uuid;
      RETURN;
    END IF;
    INSERT INTO quest_issues AS issued (
      program_id, participation_id, run_id, quest_identity_id, definition_id, published_copy, started_at, deadline_at
    ) VALUES (
      v_participation.program_id, v_participation.participation_id, p_run,
      v_offer.quest_identity_id, v_offer.definition_id, v_offer.action, v_now,
      v_now + v_offer.duration_seconds * INTERVAL '1 second'
    ) RETURNING issued.issue_id INTO v_receipt;
    v_outcome := 'issued';
  END IF;

  INSERT INTO quest_start_requests VALUES (v_participation.participation_id, p_key, v_digest, v_receipt);
  RETURN QUERY SELECT v_outcome, v_receipt;
END;
$$;

-- Retain the original database signature for existing database callers and saved requests.
CREATE OR REPLACE FUNCTION issue_next_quest(p_account uuid, p_run uuid, p_key text)
RETURNS TABLE (outcome text, issue_id uuid) LANGUAGE sql AS $$
  SELECT * FROM issue_next_quest(p_account, p_run, p_key, NULL::bytea)
$$;

CREATE FUNCTION expire_due_quests(p_limit integer)
RETURNS integer LANGUAGE sql AS $$
  WITH now_at AS MATERIALIZED (SELECT clock_timestamp() AS at),
  due AS (
    SELECT issue_id FROM quest_issues CROSS JOIN now_at
    WHERE state IN ('issued', 'needs_resubmission') AND deadline_at < now_at.at
    ORDER BY deadline_at, issue_id LIMIT greatest(0, least(100, coalesce(p_limit, 0)))
    FOR UPDATE SKIP LOCKED
  ), expired AS (
    UPDATE quest_issues issue SET state = 'expired', state_version = issue.state_version + 1
    FROM due WHERE issue.issue_id = due.issue_id RETURNING 1
  )
  SELECT count(*)::integer FROM expired
$$;

COMMIT;
