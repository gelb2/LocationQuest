BEGIN;

-- What operators learned from public data files, and the place candidates that fixed rules found in them.
-- The files stay in the file archive. This keeps their name, address, version, SHA-256, terms and date only.
-- Rules: SOURCE-PIPELINE-CANON.md. Nothing here changes existing places, courses or missions.
CREATE TABLE source_snapshots (
  snapshot_id uuid PRIMARY KEY,
  dataset text NOT NULL CHECK (dataset ~ '^[0-9]{8}$'),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  provider text NOT NULL CHECK (char_length(provider) BETWEEN 1 AND 120),
  url text NOT NULL CHECK (url ~ '^https://' AND char_length(url) <= 300),
  reuse_scope text NOT NULL CHECK (char_length(reuse_scope) BETWEEN 1 AND 120),
  area_code text NOT NULL CHECK (char_length(area_code) BETWEEN 1 AND 80),
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 200),
  archive_path text NOT NULL CHECK (archive_path ~ '^public-data/[A-Za-z0-9._/-]+$' AND char_length(archive_path) <= 300),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 1000000),
  data_date date,
  parser_version text NOT NULL CHECK (char_length(parser_version) BETWEEN 1 AND 40),
  row_count integer NOT NULL CHECK (row_count > 0),
  excluded jsonb NOT NULL CHECK (jsonb_typeof(excluded) = 'object'),
  received_by uuid NOT NULL REFERENCES accounts,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (dataset, content_sha256)
);
CREATE INDEX source_snapshots_recent ON source_snapshots (received_at DESC, snapshot_id);

CREATE TABLE place_candidates (
  candidate_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_id uuid NOT NULL REFERENCES source_snapshots,
  row_no integer NOT NULL CHECK (row_no >= 0),
  record text NOT NULL CHECK (char_length(record) BETWEEN 1 AND 200),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  kind text NOT NULL CHECK (char_length(kind) BETWEEN 1 AND 40),
  address text NOT NULL CHECK (char_length(address) BETWEEN 1 AND 200),
  latitude double precision NOT NULL CHECK (latitude BETWEEN 33 AND 39),
  longitude double precision NOT NULL CHECK (longitude BETWEEN 124 AND 132),
  labels text[] NOT NULL CHECK (cardinality(labels) BETWEEN 1 AND 12),
  facts jsonb NOT NULL CHECK (jsonb_typeof(facts) = 'object'),
  source_row jsonb NOT NULL CHECK (jsonb_typeof(source_row) = 'object' AND octet_length(source_row::text) <= 8000),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'published', 'rejected')),
  state_version integer NOT NULL DEFAULT 1 CHECK (state_version > 0),
  decided_by uuid REFERENCES accounts,
  decided_at timestamptz,
  basis text CHECK (basis IN ('second_source', 'field_check')),
  label text,
  reason text CHECK (char_length(reason) BETWEEN 1 AND 300),
  submission_id uuid REFERENCES place_submissions,
  UNIQUE (snapshot_id, record),
  CHECK ((state = 'pending') = (decided_by IS NULL)),
  CHECK ((decided_by IS NULL) = (decided_at IS NULL)),
  CHECK ((state = 'published') = (submission_id IS NOT NULL)),
  CHECK ((state = 'published') = (basis IS NOT NULL AND label IS NOT NULL))
);
CREATE INDEX place_candidates_by_snapshot ON place_candidates (snapshot_id, state, row_no);
CREATE INDEX place_candidates_by_record ON place_candidates (record) WHERE state = 'published';

-- Metres on a local flat grid. Good to a few centimetres at the distances compared here.
CREATE FUNCTION source_distance_m(p_lat1 double precision, p_lon1 double precision, p_lat2 double precision, p_lon2 double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
  SELECT 111320 * sqrt(power(p_lat2 - p_lat1, 2) + power((p_lon2 - p_lon1) * cos(radians(p_lat1)), 2))
$$;

-- One snapshot per dataset and file hash. A candidate keeps only its own original row.
CREATE FUNCTION receive_source_snapshot(p_actor uuid, p_snapshot uuid, p_meta jsonb, p_sha256 text, p_candidates jsonb)
RETURNS TABLE (outcome text, snapshot_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_existing uuid;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::uuid; RETURN; END IF;
  IF p_snapshot IS NULL OR p_meta IS NULL OR p_sha256 IS NULL OR p_sha256 !~ '^[0-9a-f]{64}$'
     OR jsonb_typeof(p_candidates) IS DISTINCT FROM 'array' OR jsonb_array_length(p_candidates) NOT BETWEEN 1 AND 5000 THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(710113640);
  SELECT existing.snapshot_id INTO v_existing FROM public.source_snapshots existing
    WHERE existing.dataset = p_meta->>'dataset' AND existing.content_sha256 = p_sha256;
  IF FOUND THEN RETURN QUERY SELECT 'existing'::text, v_existing; RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.source_snapshots existing WHERE existing.snapshot_id = p_snapshot) THEN
    RETURN QUERY SELECT 'conflict'::text, NULL::uuid; RETURN;
  END IF;
  INSERT INTO public.source_snapshots (snapshot_id, dataset, title, provider, url, reuse_scope, area_code, file_name, archive_path,
    content_sha256, byte_size, data_date, parser_version, row_count, excluded, received_by)
  VALUES (p_snapshot, p_meta->>'dataset', p_meta->>'title', p_meta->>'provider', p_meta->>'url', p_meta->>'reuseScope',
    p_meta->>'areaCode', p_meta->>'fileName', p_meta->>'archivePath', p_sha256, (p_meta->>'byteSize')::integer,
    (p_meta->>'dataDate')::date, p_meta->>'parserVersion', (p_meta->>'rowCount')::integer, p_meta->'excluded', p_actor);
  INSERT INTO public.place_candidates (snapshot_id, row_no, record, name, kind, address, latitude, longitude, labels, facts, source_row)
  SELECT p_snapshot, row.row_no, row.record, row.name, row.kind, row.address, row.latitude, row.longitude,
    ARRAY(SELECT jsonb_array_elements_text(row.labels)), row.facts, row.source_row
  FROM jsonb_to_recordset(p_candidates) AS row (row_no integer, record text, name text, kind text, address text,
    latitude double precision, longitude double precision, labels jsonb, facts jsonb, source_row jsonb);
  RETURN QUERY SELECT 'created'::text, p_snapshot;
END;
$$;

-- Approval publishes the place through the existing place publication, in the same transaction.
CREATE FUNCTION decide_place_candidate(p_actor uuid, p_candidate uuid, p_version integer, p_decision text, p_basis text, p_label text, p_reason text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_candidate public.place_candidates%ROWTYPE;
  v_snapshot public.source_snapshots%ROWTYPE;
  v_submission uuid;
  v_outcome text;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_version IS NULL OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300
     OR p_decision IS NULL OR p_decision NOT IN ('published', 'rejected')
     OR (p_decision = 'published' AND (p_basis IS NULL OR p_basis NOT IN ('second_source', 'field_check') OR p_label IS NULL)) THEN
    RETURN 'invalid';
  END IF;
  SELECT * INTO v_candidate FROM public.place_candidates WHERE candidate_id = p_candidate FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_candidate.state_version <> p_version THEN RETURN 'conflict'; END IF;
  IF v_candidate.state <> 'pending' THEN RETURN 'decided'; END IF;

  IF p_decision = 'rejected' THEN
    UPDATE public.place_candidates SET state = 'rejected', state_version = p_version + 1, decided_by = p_actor,
      decided_at = clock_timestamp(), reason = btrim(p_reason) WHERE candidate_id = p_candidate;
    RETURN 'rejected';
  END IF;

  IF NOT p_label = ANY(v_candidate.labels) THEN RETURN 'invalid'; END IF;
  SELECT * INTO STRICT v_snapshot FROM public.source_snapshots WHERE snapshot_id = v_candidate.snapshot_id;
  PERFORM pg_advisory_xact_lock(710113641);
  IF EXISTS (SELECT 1 FROM public.place_candidates other WHERE other.record = v_candidate.record AND other.state = 'published') THEN
    RETURN 'already_published';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.places place
    JOIN public.place_versions version ON version.place_version_id = place.current_public_version_id
    JOIN public.place_entrance_versions entrance ON entrance.place_version_id = version.place_version_id
    WHERE place.status IN ('active', 'paused')
      AND lower(replace(version.name, ' ', '')) = lower(replace(v_candidate.name, ' ', ''))
      AND public.source_distance_m(v_candidate.latitude, v_candidate.longitude, entrance.latitude, entrance.longitude) <= 100
  ) THEN
    RETURN 'duplicate_place';
  END IF;
  IF p_basis = 'second_source' AND NOT EXISTS (
    SELECT 1 FROM public.place_candidates other JOIN public.source_snapshots source USING (snapshot_id)
    WHERE source.dataset <> v_snapshot.dataset
      AND public.source_distance_m(v_candidate.latitude, v_candidate.longitude, other.latitude, other.longitude) <= 15
  ) THEN
    RETURN 'no_second_source';
  END IF;

  SELECT submitted.outcome, submitted.submission_id INTO v_outcome, v_submission FROM public.submit_place(
    p_actor, 'source.' || p_candidate::text, NULL, NULL,
    jsonb_build_object('operation', 'create', 'details', jsonb_build_object(
      'name', v_candidate.name, 'kind', v_candidate.kind, 'areaCode', v_snapshot.area_code, 'address', v_candidate.address,
      'items', '[]'::jsonb,
      'source', jsonb_build_object('provider', v_snapshot.provider, 'reuseScope', v_snapshot.reuse_scope,
        'externalId', v_candidate.record, 'url', v_snapshot.url),
      'entrances', jsonb_build_array(jsonb_build_object('label', p_label,
        'latitude', v_candidate.latitude, 'longitude', v_candidate.longitude)))),
    btrim(p_reason)) AS submitted;
  IF v_outcome IS DISTINCT FROM 'saved' THEN RAISE EXCEPTION USING ERRCODE = 'LQ002', MESSAGE = coalesce(v_outcome, 'submit_place'); END IF;
  UPDATE public.place_candidates SET state = 'published', state_version = p_version + 1, decided_by = p_actor,
    decided_at = clock_timestamp(), basis = p_basis, label = p_label, reason = btrim(p_reason), submission_id = v_submission
  WHERE candidate_id = p_candidate;
  RETURN 'published';
END;
$$;

REVOKE EXECUTE ON FUNCTION source_distance_m(double precision, double precision, double precision, double precision),
  receive_source_snapshot(uuid, uuid, jsonb, text, jsonb),
  decide_place_candidate(uuid, uuid, integer, text, text, text, text) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (36);

COMMIT;
