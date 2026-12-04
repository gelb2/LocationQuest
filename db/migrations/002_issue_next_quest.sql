BEGIN;

-- Serialize edits of the identity map against issuance, while letting independent
-- participants issue quests concurrently. All writers of the alias table use this lock.
CREATE FUNCTION merge_quest_identity(p_alias uuid, p_representative uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_representative uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(710113628);
  IF p_alias IS NULL OR p_representative IS NULL OR p_alias = p_representative OR
     NOT EXISTS (SELECT 1 FROM quest_identities WHERE quest_identity_id = p_alias) OR
     NOT EXISTS (SELECT 1 FROM quest_identities WHERE quest_identity_id = p_representative) THEN
    RAISE EXCEPTION 'Invalid quest identity merge';
  END IF;
  SELECT coalesce((SELECT canonical_id FROM quest_identity_aliases WHERE alias_id = p_representative),
                  p_representative) INTO v_representative;
  IF p_alias = v_representative THEN
    RAISE EXCEPTION 'Cannot turn an identity representative into its own alias';
  END IF;
  IF EXISTS (SELECT 1 FROM quest_identity_aliases WHERE alias_id = p_alias AND canonical_id <> v_representative) THEN
    RAISE EXCEPTION 'Quest identity is already paired with a different representative';
  END IF;
  UPDATE quest_identity_aliases SET canonical_id = v_representative WHERE canonical_id = p_alias;
  INSERT INTO quest_identity_aliases VALUES (p_alias, v_representative) ON CONFLICT (alias_id) DO NOTHING;
END;
$$;

CREATE FUNCTION issue_next_quest(p_account uuid, p_run uuid, p_key text)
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

  PERFORM pg_advisory_xact_lock_shared(710113628);
  SELECT participant.* INTO v_participation
  FROM program_participations participant JOIN course_runs run USING (program_id)
  WHERE participant.account_id = p_account AND run.run_id = p_run
  FOR UPDATE OF participant;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid;
    RETURN;
  END IF;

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

COMMIT;
