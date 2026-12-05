-- Place features and action templates: what a public place has, where that came from and whether someone checked it, and the
-- mission shapes that need those features. Rules: SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식

CREATE TABLE action_templates (
  template_id text NOT NULL CHECK (template_id ~ '^[a-z]+/[a-z-]+$'),
  version integer NOT NULL CHECK (version >= 1),
  action_family text NOT NULL,
  criteria_family text NOT NULL,
  needs text NOT NULL CHECK (needs IN ('entrance', 'facility', 'stream', 'stop_number', 'view', 'sunset')),
  copy text NOT NULL CHECK (copy LIKE '%{장소}%'),
  judging text NOT NULL CHECK (judging IN ('location_or_operator', 'operator')),
  difficulty integer NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  field_check boolean NOT NULL,
  active boolean NOT NULL,
  PRIMARY KEY (template_id, version)
);

-- The six shapes of the quest generation plan. Only shapes that public data alone can support are active; the view and sunset
-- shapes wait for field checks and a decision on time windows.
INSERT INTO action_templates VALUES
  ('sign/whole', 1, 'sign', 'whole', 'entrance', '{장소}의 표지판 전체를 찍으세요.', 'location_or_operator', 1, false, true),
  ('facility/inside', 1, 'facility', 'inside', 'facility', '{장소} 안에서 {대상}{조사} 보이게 찍으세요.', 'operator', 2, true, true),
  ('pair/bridge-stream', 1, 'pair', 'bridge-stream', 'stream', '{장소} 옆에서 다리와 {대상}{조사} 함께 보이게 찍으세요.', 'operator', 2, true, true),
  ('sign/number', 1, 'sign', 'number', 'stop_number', '{장소} 표지판의 {대상} 번호가 보이게 찍으세요.', 'location_or_operator', 1, false, true),
  ('view/below', 1, 'view', 'below', 'view', '{장소}에서 아래쪽 {대상}{조사} 보이게 찍으세요.', 'operator', 3, true, false),
  ('time/sunset', 1, 'time', 'sunset', 'sunset', '해 질 무렵 {장소}에서 서쪽 하늘과 {대상}{조사} 함께 보이게 찍으세요.', 'operator', 3, true, false);

CREATE TABLE place_features (
  feature_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES places,
  kind text NOT NULL CHECK (kind IN ('facility', 'stream', 'stop_number', 'view', 'sunset')),
  value text NOT NULL CHECK (char_length(value) BETWEEN 1 AND 60),
  source text NOT NULL CHECK (char_length(source) BETWEEN 1 AND 200),
  candidate_id uuid REFERENCES place_candidates,
  status text NOT NULL CHECK (status IN ('unverified', 'field_check')),
  checked_by uuid REFERENCES accounts,
  checked_at timestamptz,
  check_note text CHECK (char_length(check_note) BETWEEN 1 AND 500),
  created_by uuid REFERENCES accounts,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  CHECK ((status = 'field_check') = (checked_at IS NOT NULL) AND (checked_by IS NULL) = (checked_at IS NULL) AND (checked_at IS NULL) = (check_note IS NULL)),
  UNIQUE (place_id, kind, value)
);
CREATE INDEX place_features_place ON place_features (place_id, kind);

-- Facilities a published candidate's file listed. The one the place administrator chose at approval after a field check counts as
-- checked; the rest wait for a field check, because a facility in the file may not be there.
CREATE FUNCTION candidate_features(p_candidate uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  added integer;
BEGIN
  INSERT INTO public.place_features (place_id, kind, value, source, candidate_id, status, checked_by, checked_at, check_note, created_by)
  SELECT report.place_id, 'facility', facility.name, snapshot.title || ' · ' || candidate.record, candidate.candidate_id,
    CASE WHEN candidate.basis = 'field_check' AND candidate.label = facility.label THEN 'field_check' ELSE 'unverified' END,
    CASE WHEN candidate.basis = 'field_check' AND candidate.label = facility.label THEN candidate.decided_by END,
    CASE WHEN candidate.basis = 'field_check' AND candidate.label = facility.label THEN candidate.decided_at END,
    CASE WHEN candidate.basis = 'field_check' AND candidate.label = facility.label THEN candidate.reason END,
    candidate.decided_by
  FROM public.place_candidates candidate
  JOIN public.source_snapshots snapshot USING (snapshot_id)
  JOIN public.place_submissions report ON report.submission_id = candidate.submission_id
  CROSS JOIN LATERAL (SELECT label, substring(label FROM '^안에서 (.+)[이가] 보이게$') AS name FROM unnest(candidate.labels) label) facility
  WHERE candidate.candidate_id = p_candidate AND candidate.state = 'published' AND report.place_id IS NOT NULL
    AND facility.name IS NOT NULL AND char_length(facility.name) <= 60
  ON CONFLICT (place_id, kind, value) DO NOTHING;
  GET DIAGNOSTICS added = ROW_COUNT;
  RETURN added;
END;
$$;

CREATE FUNCTION add_candidate_features() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM public.candidate_features(NEW.candidate_id);
  RETURN NULL;
END;
$$;
CREATE TRIGGER add_candidate_features AFTER UPDATE OF state ON place_candidates
FOR EACH ROW WHEN (OLD.state <> 'published' AND NEW.state = 'published') EXECUTE FUNCTION add_candidate_features();

SELECT candidate_features(candidate_id) FROM place_candidates WHERE state = 'published';

-- A place administrator records a field check of a feature, or adds one seen on site. The revision guards against two people at once.
CREATE FUNCTION check_place_feature(p_actor uuid, p_feature uuid, p_revision integer, p_note text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_feature public.place_features%ROWTYPE;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_note IS NULL OR char_length(btrim(p_note)) NOT BETWEEN 1 AND 500 OR p_revision IS NULL THEN RETURN 'invalid'; END IF;
  SELECT * INTO v_feature FROM public.place_features WHERE feature_id = p_feature FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_feature.revision <> p_revision THEN RETURN 'conflict'; END IF;
  IF v_feature.status = 'field_check' THEN RETURN 'unchanged'; END IF;
  UPDATE public.place_features SET status = 'field_check', checked_by = p_actor, checked_at = clock_timestamp(), check_note = btrim(p_note),
    revision = revision + 1 WHERE feature_id = p_feature;
  RETURN 'checked';
END;
$$;

CREATE FUNCTION add_place_feature(p_actor uuid, p_place uuid, p_kind text, p_value text, p_note text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('facility', 'stream', 'stop_number') OR p_value IS NULL OR char_length(btrim(p_value)) NOT BETWEEN 1 AND 60
     OR p_note IS NULL OR char_length(btrim(p_note)) NOT BETWEEN 1 AND 500 THEN RETURN 'invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.places WHERE place_id = p_place AND status IN ('active', 'paused')) THEN RETURN 'not_found'; END IF;
  INSERT INTO public.place_features (place_id, kind, value, source, status, checked_by, checked_at, check_note, created_by)
  VALUES (p_place, p_kind, btrim(p_value), '현장 확인', 'field_check', p_actor, clock_timestamp(), btrim(p_note), p_actor)
  ON CONFLICT (place_id, kind, value) DO NOTHING;
  RETURN CASE WHEN FOUND THEN 'added' ELSE 'exists' END;
END;
$$;
REVOKE EXECUTE ON FUNCTION candidate_features(uuid), add_candidate_features(), check_place_feature(uuid,uuid,integer,text),
  add_place_feature(uuid,uuid,text,text,text) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (47);
