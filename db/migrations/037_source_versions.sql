-- Second sources that agree by kind, name and shape, and each new file of a dataset compared with the one before it.
-- Rules: SOURCE-PIPELINE-CANON.md. Adds two nullable columns and new helper functions, and replaces the bodies of the two source
-- functions with the same arguments, so the code before this migration keeps working. Existing places, courses and missions stay.
ALTER TABLE place_candidates ADD COLUMN shape jsonb
  CHECK (shape IS NULL OR (jsonb_typeof(shape) = 'object' AND octet_length(shape::text) <= 8000));
ALTER TABLE source_snapshots ADD COLUMN previous_snapshot_id uuid REFERENCES source_snapshots;
CREATE INDEX place_candidates_by_kind ON place_candidates (kind, latitude);
CREATE INDEX source_snapshots_by_dataset ON source_snapshots (dataset, area_code, received_at DESC);

-- Two names agree when one holds the other once spaces, marks and the city's own name are left out, as db/places/find_places.py.
CREATE FUNCTION source_names_agree(p_a text, p_b text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT char_length(a) >= 2 AND char_length(b) >= 2 AND (strpos(a, b) > 0 OR strpos(b, a) > 0)
  FROM (SELECT lower(regexp_replace(coalesce(p_a, ''), '[[:space:]·.,()-]|경기도|광주시|광주', '', 'g')) AS a,
               lower(regexp_replace(coalesce(p_b, ''), '[[:space:]·.,()-]|경기도|광주시|광주', '', 'g')) AS b) plain
$$;

-- The vertices of a candidate's shape in metres east and north of (p_lat0, p_lon0). Without a line or rings, its point.
CREATE FUNCTION source_shape_points(p_lat double precision, p_lon double precision, p_shape jsonb, p_lat0 double precision, p_lon0 double precision)
RETURNS TABLE (part integer, seq integer, ring boolean, x double precision, y double precision) LANGUAGE sql IMMUTABLE AS $$
  SELECT 0, 0, false, (p_lon - p_lon0) * 111320 * cos(radians(p_lat0)), (p_lat - p_lat0) * 111320
  WHERE jsonb_typeof(p_shape->'line') IS DISTINCT FROM 'array' AND jsonb_typeof(p_shape->'rings') IS DISTINCT FROM 'array'
  UNION ALL
  SELECT 0, point.seq::integer, false, ((point.value->>1)::double precision - p_lon0) * 111320 * cos(radians(p_lat0)),
    ((point.value->>0)::double precision - p_lat0) * 111320
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_shape->'line') = 'array' THEN p_shape->'line' ELSE '[]' END) WITH ORDINALITY AS point(value, seq)
  UNION ALL
  SELECT ring.seq::integer, point.seq::integer, true, ((point.value->>1)::double precision - p_lon0) * 111320 * cos(radians(p_lat0)),
    ((point.value->>0)::double precision - p_lat0) * 111320
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_shape->'rings') = 'array' THEN p_shape->'rings' ELSE '[]' END) WITH ORDINALITY AS ring(value, seq),
    jsonb_array_elements(ring.value) WITH ORDINALITY AS point(value, seq)
$$;

CREATE FUNCTION source_point_segment_m(px double precision, py double precision, x1 double precision, y1 double precision,
  x2 double precision, y2 double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
  SELECT sqrt(power(px - x1 - t * (x2 - x1), 2) + power(py - y1 - t * (y2 - y1), 2))
  FROM (SELECT CASE WHEN x1 = x2 AND y1 = y2 THEN 0
    ELSE greatest(0, least(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / (power(x2 - x1, 2) + power(y2 - y1, 2)))) END AS t) along
$$;

-- 0 when the two segments cross, else the nearest gap between them.
CREATE FUNCTION source_segment_gap_m(ax1 double precision, ay1 double precision, ax2 double precision, ay2 double precision,
  bx1 double precision, by1 double precision, bx2 double precision, by2 double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN sign((ax2 - ax1) * (by1 - ay1) - (ay2 - ay1) * (bx1 - ax1)) * sign((ax2 - ax1) * (by2 - ay1) - (ay2 - ay1) * (bx2 - ax1)) < 0
     AND sign((bx2 - bx1) * (ay1 - by1) - (by2 - by1) * (ax1 - bx1)) * sign((bx2 - bx1) * (ay2 - by1) - (by2 - by1) * (ax2 - bx1)) < 0 THEN 0
    ELSE least(public.source_point_segment_m(ax1, ay1, bx1, by1, bx2, by2), public.source_point_segment_m(ax2, ay2, bx1, by1, bx2, by2),
      public.source_point_segment_m(bx1, by1, ax1, ay1, ax2, ay2), public.source_point_segment_m(bx2, by2, ax1, ay1, ax2, ay2)) END
$$;

-- Metres between two candidates' shapes: 0 when a vertex of one lies inside a ring of the other or their edges cross.
CREATE FUNCTION source_shape_gap_m(a_lat double precision, a_lon double precision, a_shape jsonb,
  b_lat double precision, b_lon double precision, b_shape jsonb)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
  WITH a AS (SELECT * FROM public.source_shape_points(a_lat, a_lon, a_shape, a_lat, a_lon)),
  b AS (SELECT * FROM public.source_shape_points(b_lat, b_lon, b_shape, a_lat, a_lon)),
  ae AS (SELECT ring, x AS x1, y AS y1, coalesce(lead(x) OVER w, x) AS x2, coalesce(lead(y) OVER w, y) AS y2,
      lead(x) OVER w IS NOT NULL OR count(*) OVER (PARTITION BY part) = 1 AS edge
    FROM a WINDOW w AS (PARTITION BY part ORDER BY seq)),
  be AS (SELECT ring, x AS x1, y AS y1, coalesce(lead(x) OVER w, x) AS x2, coalesce(lead(y) OVER w, y) AS y2,
      lead(x) OVER w IS NOT NULL OR count(*) OVER (PARTITION BY part) = 1 AS edge
    FROM b WINDOW w AS (PARTITION BY part ORDER BY seq))
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM b v WHERE (SELECT count(*) FROM ae e WHERE e.edge AND e.ring AND (e.y1 > v.y) <> (e.y2 > v.y)
      AND v.x < (e.x2 - e.x1) * (v.y - e.y1) / (e.y2 - e.y1) + e.x1) % 2 = 1) THEN 0
    WHEN EXISTS (SELECT 1 FROM a v WHERE (SELECT count(*) FROM be e WHERE e.edge AND e.ring AND (e.y1 > v.y) <> (e.y2 > v.y)
      AND v.x < (e.x2 - e.x1) * (v.y - e.y1) / (e.y2 - e.y1) + e.x1) % 2 = 1) THEN 0
    ELSE (SELECT min(public.source_segment_gap_m(ae.x1, ae.y1, ae.x2, ae.y2, be.x1, be.y1, be.x2, be.y2)) FROM ae, be WHERE ae.edge AND be.edge)
  END
$$;

-- Metres between two candidates that name the same place: the same kind, agreeing names and shapes within 15 m. Otherwise NULL.
-- The caller checks that they come from different datasets.
CREATE FUNCTION source_second_source_m(p_a place_candidates, p_b place_candidates) RETURNS double precision LANGUAGE sql STABLE AS $$
  SELECT gap FROM (SELECT public.source_shape_gap_m(p_a.latitude, p_a.longitude, p_a.shape, p_b.latitude, p_b.longitude, p_b.shape) AS gap) measured
  WHERE p_a.kind = p_b.kind AND public.source_names_agree(p_a.name, p_b.name) AND gap <= 15
$$;

-- One snapshot per dataset and file hash. A new file of the same dataset and area is compared with the latest one before it,
-- and is not saved when it has fewer than half of that one's candidates (at least 10). A candidate keeps only its own original row.
CREATE OR REPLACE FUNCTION receive_source_snapshot(p_actor uuid, p_snapshot uuid, p_meta jsonb, p_sha256 text, p_candidates jsonb)
RETURNS TABLE (outcome text, snapshot_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_existing uuid;
  v_previous uuid;
  v_previous_count integer;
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
  SELECT before.snapshot_id, (SELECT count(*) FROM public.place_candidates c WHERE c.snapshot_id = before.snapshot_id)
    INTO v_previous, v_previous_count
  FROM public.source_snapshots before
  WHERE before.dataset = p_meta->>'dataset' AND before.area_code = p_meta->>'areaCode'
  ORDER BY before.received_at DESC, before.snapshot_id DESC LIMIT 1;
  IF v_previous_count >= 10 AND jsonb_array_length(p_candidates) * 2 < v_previous_count THEN
    RETURN QUERY SELECT 'shrunk'::text, v_previous; RETURN;
  END IF;
  INSERT INTO public.source_snapshots (snapshot_id, dataset, title, provider, url, reuse_scope, area_code, file_name, archive_path,
    content_sha256, byte_size, data_date, parser_version, row_count, excluded, received_by, previous_snapshot_id)
  VALUES (p_snapshot, p_meta->>'dataset', p_meta->>'title', p_meta->>'provider', p_meta->>'url', p_meta->>'reuseScope',
    p_meta->>'areaCode', p_meta->>'fileName', p_meta->>'archivePath', p_sha256, (p_meta->>'byteSize')::integer,
    (p_meta->>'dataDate')::date, p_meta->>'parserVersion', (p_meta->>'rowCount')::integer, p_meta->'excluded', p_actor, v_previous);
  INSERT INTO public.place_candidates (snapshot_id, row_no, record, name, kind, address, latitude, longitude, labels, facts, source_row, shape)
  SELECT p_snapshot, row.row_no, row.record, row.name, row.kind, row.address, row.latitude, row.longitude,
    ARRAY(SELECT jsonb_array_elements_text(row.labels)), row.facts, row.source_row, row.shape
  FROM jsonb_to_recordset(p_candidates) AS row (row_no integer, record text, name text, kind text, address text,
    latitude double precision, longitude double precision, labels jsonb, facts jsonb, source_row jsonb, shape jsonb);
  RETURN QUERY SELECT 'created'::text, p_snapshot;
END;
$$;

-- Approval publishes the place through the existing place publication, in the same transaction. A second source is a candidate of
-- another dataset that names the same place by source_second_source_m.
CREATE OR REPLACE FUNCTION decide_place_candidate(p_actor uuid, p_candidate uuid, p_version integer, p_decision text, p_basis text, p_label text, p_reason text)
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
    WHERE source.dataset <> v_snapshot.dataset AND other.kind = v_candidate.kind
      AND abs(other.latitude - v_candidate.latitude) < 0.01 AND abs(other.longitude - v_candidate.longitude) < 0.012
      AND public.source_second_source_m(v_candidate, other) IS NOT NULL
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


REVOKE EXECUTE ON FUNCTION source_names_agree(text, text),
  source_shape_points(double precision, double precision, jsonb, double precision, double precision),
  source_point_segment_m(double precision, double precision, double precision, double precision, double precision, double precision),
  source_segment_gap_m(double precision, double precision, double precision, double precision, double precision, double precision, double precision, double precision),
  source_shape_gap_m(double precision, double precision, jsonb, double precision, double precision, jsonb),
  source_second_source_m(place_candidates, place_candidates) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (37);
