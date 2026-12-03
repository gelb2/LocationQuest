BEGIN;

ALTER TABLE place_submissions
  ADD COLUMN submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  ADD COLUMN review_key text;
CREATE INDEX place_submissions_pending ON place_submissions (submitted_at DESC, submission_id DESC)
  WHERE state = 'submitted';

-- Names can change without changing the identity used by a printed quest.
ALTER TABLE place_observations ADD COLUMN item_name text;
UPDATE place_observations observation SET item_name = item.name
FROM place_items item WHERE item.item_id = observation.item_id;

CREATE FUNCTION review_place_submission(p_actor uuid, p_submission uuid, p_key text, p_decision text, p_reason text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  report place_submissions%ROWTYPE;
  target places%ROWTYPE;
  version_id uuid;
  version_number integer;
  source_id uuid;
  entrance_id uuid;
  item_id uuid;
  entry jsonb;
  details jsonb;
  decision_at timestamptz;
BEGIN
  PERFORM 1 FROM account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;

  SELECT * INTO report FROM place_submissions WHERE submission_id = p_submission FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF report.state <> 'submitted' THEN
    IF report.reviewed_by = p_actor AND report.review_key = p_key THEN
      IF report.state = p_decision AND report.reason = p_reason THEN RETURN 'replay'; END IF;
      RETURN 'idempotency_conflict';
    END IF;
    RETURN 'state_changed';
  END IF;

  decision_at := clock_timestamp();
  IF p_decision = 'published' THEN
    IF report.place_id IS NOT NULL THEN
      SELECT * INTO STRICT target FROM places WHERE place_id = report.place_id FOR NO KEY UPDATE;
      IF target.current_public_version_id IS DISTINCT FROM report.base_version_id
        OR target.status NOT IN ('active', 'paused') THEN
        RETURN 'stale_place_version';
      END IF;
    END IF;

    IF report.proposal->>'operation' = 'close' THEN
      version_id := target.current_public_version_id;
      UPDATE places SET status = 'archived' WHERE place_id = target.place_id;
    ELSE
      details := report.proposal->'details';
      IF target.place_id IS NULL THEN
        INSERT INTO places DEFAULT VALUES RETURNING * INTO target;
      END IF;
      SELECT coalesce(max(version_no), 0) + 1 INTO version_number
      FROM place_versions WHERE place_id = target.place_id;
      INSERT INTO place_versions (place_id, version_no, name, kind, area_code, address, published_at)
      VALUES (target.place_id, version_number, details->>'name', details->>'kind',
              details->>'areaCode', details->>'address', decision_at)
      RETURNING place_version_id INTO version_id;

      INSERT INTO place_sources (provider, reuse_scope, external_id, url)
      VALUES (details#>>'{source,provider}', details#>>'{source,reuseScope}',
              details#>>'{source,externalId}', details#>>'{source,url}')
      RETURNING place_sources.source_id INTO source_id;
      INSERT INTO place_version_sources
      SELECT version_id, source_id, field FROM unnest(ARRAY['name','kind','area_code','address','entrances','items']) field;

      FOR entry IN SELECT value FROM jsonb_array_elements(details->'entrances') LOOP
        entrance_id := (entry->>'id')::uuid;
        IF entrance_id IS NULL THEN
          INSERT INTO place_entrances (place_id) VALUES (target.place_id)
          RETURNING place_entrances.entrance_id INTO entrance_id;
        END IF;
        INSERT INTO place_entrance_versions VALUES (
          target.place_id, version_id, entrance_id, entry->>'label',
          (entry->>'latitude')::double precision, (entry->>'longitude')::double precision, decision_at
        );
      END LOOP;

      FOR entry IN SELECT value FROM jsonb_array_elements(details->'items') LOOP
        item_id := (entry->>'id')::uuid;
        IF item_id IS NULL THEN
          INSERT INTO place_items (place_id, name) VALUES (target.place_id, entry->>'name')
          RETURNING place_items.item_id INTO item_id;
        END IF;
        INSERT INTO place_observations (
          place_id, place_version_id, item_id, item_name, source_id, value_krw, unit, observed_at, valid_until
        ) VALUES (
          target.place_id, version_id, item_id, entry->>'name', source_id,
          (entry->>'priceKrw')::integer, entry->>'unit',
          (entry->>'observedAt')::timestamptz, (entry->>'validUntil')::timestamptz
        );
      END LOOP;

      UPDATE places SET status = 'active', current_public_version_id = version_id
      WHERE place_id = target.place_id;
    END IF;
  END IF;

  UPDATE place_submissions SET state = p_decision, reviewed_by = p_actor,
    reviewed_at = decision_at, reason = p_reason, review_key = p_key,
    place_id = coalesce(target.place_id, report.place_id), published_version_id = version_id
  WHERE submission_id = p_submission;
  RETURN 'saved';
END;
$$;

CREATE FUNCTION submit_place(
  p_actor uuid, p_key text, p_place uuid, p_base uuid, p_proposal jsonb, p_publish_reason text
)
RETURNS TABLE (outcome text, submission_id uuid) LANGUAGE plpgsql AS $$
DECLARE
  request_hash bytea := sha256(convert_to(jsonb_build_array(p_place, p_base, p_proposal, p_publish_reason)::text, 'UTF8'));
  report place_submissions%ROWTYPE;
  entry jsonb;
  review_outcome text;
BEGIN
  IF p_publish_reason IS NOT NULL THEN
    PERFORM 1 FROM account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR SHARE;
    IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::uuid; RETURN; END IF;
  END IF;

  -- Serialize requests from this actor without serializing independent reporters.
  PERFORM 1 FROM accounts WHERE account_id = p_actor FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::uuid; RETURN; END IF;
  SELECT * INTO report FROM place_submissions WHERE submitted_by = p_actor AND request_key = p_key;
  IF FOUND THEN
    IF report.request_digest = request_hash THEN RETURN QUERY SELECT 'replay'::text, report.submission_id;
    ELSE RETURN QUERY SELECT 'idempotency_conflict'::text, NULL::uuid; END IF;
    RETURN;
  END IF;

  IF p_place IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM places WHERE place_id = p_place AND status IN ('active', 'paused')
      AND current_public_version_id = p_base
  ) THEN
    RETURN QUERY SELECT 'stale_place_version'::text, NULL::uuid; RETURN;
  END IF;
  FOR entry IN SELECT value FROM jsonb_array_elements(p_proposal#>'{details,entrances}') LOOP
    IF entry ? 'id' AND NOT EXISTS (
      SELECT 1 FROM place_entrances WHERE place_id = p_place AND entrance_id = (entry->>'id')::uuid
    ) THEN RETURN QUERY SELECT 'invalid_target'::text, NULL::uuid; RETURN; END IF;
  END LOOP;
  FOR entry IN SELECT value FROM jsonb_array_elements(p_proposal#>'{details,items}') LOOP
    IF entry ? 'id' AND NOT EXISTS (
      SELECT 1 FROM place_items WHERE place_id = p_place AND item_id = (entry->>'id')::uuid
    ) THEN RETURN QUERY SELECT 'invalid_target'::text, NULL::uuid; RETURN; END IF;
  END LOOP;

  INSERT INTO place_submissions (submitted_by, request_key, request_digest, place_id, base_version_id, proposal)
  VALUES (p_actor, p_key, request_hash, p_place, p_base, p_proposal) RETURNING * INTO report;
  IF p_publish_reason IS NOT NULL THEN
    review_outcome := review_place_submission(p_actor, report.submission_id, p_key, 'published', p_publish_reason);
    IF review_outcome <> 'saved' THEN
      RAISE EXCEPTION USING ERRCODE = 'LQ001', MESSAGE = review_outcome;
    END IF;
  END IF;
  RETURN QUERY SELECT 'saved'::text, report.submission_id;
END;
$$;

COMMIT;
