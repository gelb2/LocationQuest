-- 서울 건물 자동 제작기와 편집기의 저장소: 명소, 자료, 찾은 기록, 건물 설정 판본, 부품 모형, 비교와 판정, 실제 사용 기록, 발행본. 새 표와 함수만 더하고 기존 행은 바꾸지 않는다.
-- 건물 설정은 src/shared/buildings/contract.mjs의 형식이고, 조각별 대조표는 DB가 아니라 파일에 둔다. 쓰기는 모두 함수로 하고, 웹 역할은 읽기만 직접 한다.

CREATE TABLE building_landmarks (
  landmark_id text PRIMARY KEY CHECK (landmark_id ~ '^[a-z0-9-]{3,80}$'),
  city text NOT NULL DEFAULT 'seoul' CHECK (city ~ '^[a-z]+$'), zone text NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  kind text NOT NULL CHECK (kind IN ('building', 'gate', 'bridge', 'park', 'site', 'statue')),
  class text NOT NULL CHECK (class IN ('landmark', 'major')),
  latitude double precision NOT NULL, longitude double precision NOT NULL,
  building_keys text[] NOT NULL DEFAULT '{}', identity jsonb NOT NULL, listed_from text[] NOT NULL,
  state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'working', 'passed', 'deferred')),
  reason text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX building_landmarks_by_zone ON building_landmarks (city, zone, state);
CREATE INDEX building_landmarks_by_key ON building_landmarks USING gin (building_keys);

CREATE TABLE building_references (
  reference_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), landmark_id text NOT NULL REFERENCES building_landmarks,
  step smallint NOT NULL CHECK (step BETWEEN 1 AND 7),
  faces text[] NOT NULL CHECK (faces <@ ARRAY['front','left','right','rear','roof','entrance','feature']),
  url text CHECK (url ~ '^https?://' AND char_length(url) <= 2000), source_file text,
  title text NOT NULL, credit text, taken_on text, found_on date NOT NULL, query text,
  old_look boolean NOT NULL DEFAULT false, camera jsonb,
  photo_key uuid UNIQUE, photo_sha256 bytea CHECK (octet_length(photo_sha256) = 32),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'used', 'unused')),
  unused_reason text CHECK (char_length(unused_reason) BETWEEN 4 AND 500),
  CHECK ((state = 'unused') = (unused_reason IS NOT NULL)), CHECK (url IS NOT NULL OR source_file IS NOT NULL));
CREATE INDEX building_references_by_landmark ON building_references (landmark_id, step);

CREATE TABLE building_searches (
  landmark_id text NOT NULL REFERENCES building_landmarks, face text NOT NULL, round integer NOT NULL, step smallint NOT NULL CHECK (step BETWEEN 1 AND 7),
  queries text[] NOT NULL CHECK (cardinality(queries) >= 1), result text NOT NULL CHECK (result IN ('found', 'none', 'blocked')),
  agent_call uuid, searched_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY (landmark_id, face, round, step));

CREATE TABLE building_settings (
  building_key text NOT NULL CHECK (building_key ~ '^(gis_buildings/[0-9]{14}|osm/(way|relation)/[0-9]+)$'),
  city text NOT NULL DEFAULT 'seoul', version integer NOT NULL CHECK (version >= 1),
  settings jsonb NOT NULL CHECK (pg_column_size(settings) <= 16384),
  origin text NOT NULL CHECK (origin IN ('agent', 'operator', 'restore')), identity jsonb NOT NULL,
  landmark_id text REFERENCES building_landmarks, actor uuid NOT NULL REFERENCES accounts, agent_call uuid,
  note text CHECK (char_length(note) <= 500), created_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY (building_key, version));

CREATE TABLE building_models (
  model_hash text PRIMARY KEY CHECK (model_hash ~ '^[0-9a-f]{12}$'), landmark_id text NOT NULL REFERENCES building_landmarks,
  bytes integer NOT NULL, triangles integer NOT NULL CHECK (triangles BETWEEN 1 AND 60000), agent_call uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp());

CREATE TABLE building_comparisons (
  comparison_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), landmark_id text REFERENCES building_landmarks, zone text NOT NULL,
  against text NOT NULL CHECK (against IN ('photo', 'gwangju', 'floor')), reference_id uuid REFERENCES building_references,
  image_key uuid NOT NULL UNIQUE, camera jsonb NOT NULL, settings_hash text NOT NULL,
  maker_call uuid NOT NULL, judge_call uuid, verdict text CHECK (verdict IN ('pass', 'fail')), items jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (maker_call IS DISTINCT FROM judge_call), CHECK ((verdict IS NULL) = (judge_call IS NULL)), CHECK ((against = 'photo') = (reference_id IS NOT NULL)));

CREATE TABLE building_use (
  city text NOT NULL, revision integer NOT NULL, building_key text NOT NULL, kind text NOT NULL CHECK (kind IN ('auto', 'settings', 'model')),
  model text, fallback text CHECK (fallback IN ('module', 'parts', 'settings', 'error')), checks jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY (city, revision, building_key));

CREATE TABLE building_zone_results (
  run_id uuid NOT NULL, zone text NOT NULL, stage smallint NOT NULL CHECK (stage BETWEEN 1 AND 7), check_id text NOT NULL,
  result text NOT NULL CHECK (result IN ('pass', 'fail', 'waiting')), summary jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (run_id, zone, stage, check_id));

CREATE TABLE building_releases (
  city text NOT NULL, revision integer NOT NULL, manifest jsonb NOT NULL, based_on integer,
  origin text NOT NULL CHECK (origin IN ('pipeline', 'operator', 'rollback')),
  actor uuid NOT NULL REFERENCES accounts, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY (city, revision));

-- 아래 함수는 모두 장소 관리자(place_admin) 계정을 첫 인자로 받아 그 역할을 확인한다. 실행기는 같은 함수를 DB 소유자 연결로 부른다.

CREATE FUNCTION upsert_building_landmark(
  p_actor uuid, p_id text, p_city text, p_zone text, p_name text, p_kind text, p_class text, p_latitude double precision, p_longitude double precision,
  p_keys text[], p_identity jsonb, p_listed_from text[], p_state text, p_reason text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_id IS NULL OR p_id !~ '^[a-z0-9-]{3,80}$' OR p_city IS NULL OR p_city !~ '^[a-z]+$' OR p_zone IS NULL OR char_length(p_zone) NOT BETWEEN 1 AND 40
    OR p_name IS NULL OR char_length(p_name) NOT BETWEEN 1 AND 80 OR p_kind IS NULL OR p_kind NOT IN ('building', 'gate', 'bridge', 'park', 'site', 'statue')
    OR p_class IS NULL OR p_class NOT IN ('landmark', 'major') OR p_latitude IS NULL OR p_longitude IS NULL
    OR p_latitude NOT BETWEEN -90 AND 90 OR p_longitude NOT BETWEEN -180 AND 180
    OR p_keys IS NULL OR p_identity IS NULL OR jsonb_typeof(p_identity) <> 'object' OR p_listed_from IS NULL OR cardinality(p_listed_from) < 1
    OR p_state IS NULL OR p_state NOT IN ('waiting', 'working', 'passed', 'deferred')
    OR EXISTS (SELECT 1 FROM unnest(p_keys) k WHERE k !~ '^(gis_buildings/[0-9]{14}|osm/(way|relation)/[0-9]+)$') THEN
    RETURN 'invalid';
  END IF;
  IF p_state = 'deferred' AND (p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 4 AND 500) THEN RETURN 'reason_required'; END IF;
  INSERT INTO public.building_landmarks (landmark_id, city, zone, name, kind, class, latitude, longitude, building_keys, identity, listed_from, state, reason)
    VALUES (p_id, p_city, p_zone, p_name, p_kind, p_class, p_latitude, p_longitude, p_keys, p_identity, p_listed_from, p_state, btrim(p_reason))
  ON CONFLICT (landmark_id) DO UPDATE SET city = EXCLUDED.city, zone = EXCLUDED.zone, name = EXCLUDED.name, kind = EXCLUDED.kind, class = EXCLUDED.class,
    latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, building_keys = EXCLUDED.building_keys, identity = EXCLUDED.identity,
    listed_from = EXCLUDED.listed_from, state = EXCLUDED.state, reason = EXCLUDED.reason, updated_at = clock_timestamp();
  RETURN 'saved';
END;
$$;

CREATE FUNCTION save_building_settings(
  p_actor uuid, p_key text, p_base_version integer, p_settings jsonb, p_origin text, p_landmark text, p_call uuid, p_note text, p_identity jsonb DEFAULT NULL)
RETURNS TABLE (outcome text, saved_version integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_current integer;
  v_identity jsonb;
  v_landmark text;
  v_model text;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::integer; RETURN; END IF;
  IF p_key IS NULL OR p_key !~ '^(gis_buildings/[0-9]{14}|osm/(way|relation)/[0-9]+)$'
    OR p_origin IS NULL OR p_origin NOT IN ('agent', 'operator') OR (p_origin = 'agent' AND p_call IS NULL)
    OR p_base_version IS NULL OR p_base_version < 0
    OR p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' OR p_settings -> 'v' IS DISTINCT FROM '1'::jsonb OR octet_length(p_settings::text) > 16384
    OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_settings) k
               WHERE k <> ALL (ARRAY['v', 'facts', 'facade', 'entrance', 'roof', 'trims', 'signs', 'civic', 'model']))
    OR (p_identity IS NOT NULL AND jsonb_typeof(p_identity) <> 'object')
    OR (p_note IS NOT NULL AND char_length(p_note) > 500) THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::integer; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('building-settings:' || p_key, 0));
  SELECT coalesce(max(s.version), 0) INTO v_current FROM public.building_settings s WHERE s.building_key = p_key;
  IF p_base_version <> v_current THEN RETURN QUERY SELECT 'conflict'::text, v_current; RETURN; END IF;
  IF p_landmark IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.building_landmarks WHERE landmark_id = p_landmark) THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::integer; RETURN;
  END IF;
  -- 명소의 1단계 자료는 쓴 것과 안 쓴 것(이유와 함께)으로 나뉘어야 저장된다. 명소는 건물키로도 찾는다.
  IF EXISTS (SELECT 1 FROM public.building_references r JOIN public.building_landmarks l ON l.landmark_id = r.landmark_id
             WHERE r.step = 1 AND r.state = 'pending' AND (l.landmark_id = p_landmark OR p_key = ANY (l.building_keys))) THEN
    RETURN QUERY SELECT 'unused_reason_required'::text, NULL::integer; RETURN;
  END IF;
  v_model := p_settings -> 'model' ->> 'id';
  IF v_model LIKE 'parts:%' AND NOT EXISTS (SELECT 1 FROM public.building_models WHERE model_hash = substr(v_model, 7)) THEN
    RETURN QUERY SELECT 'model_missing'::text, NULL::integer; RETURN;
  END IF;
  SELECT coalesce(p_identity, s.identity) INTO v_identity FROM public.building_settings s WHERE s.building_key = p_key AND s.version = v_current;
  v_identity := coalesce(v_identity, p_identity);
  IF v_identity IS NULL THEN RETURN QUERY SELECT 'invalid'::text, NULL::integer; RETURN; END IF;
  SELECT coalesce(p_landmark, (SELECT l.landmark_id FROM public.building_landmarks l WHERE p_key = ANY (l.building_keys) ORDER BY l.landmark_id LIMIT 1))
    INTO v_landmark;
  INSERT INTO public.building_settings (building_key, version, settings, origin, identity, landmark_id, actor, agent_call, note)
    VALUES (p_key, v_current + 1, p_settings, p_origin, v_identity, v_landmark, p_actor, p_call, nullif(btrim(p_note), ''));
  RETURN QUERY SELECT 'saved'::text, v_current + 1;
END;
$$;

CREATE FUNCTION restore_building_settings(p_actor uuid, p_key text, p_version integer)
RETURNS TABLE (outcome text, saved_version integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_current integer;
  v_old public.building_settings;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::integer; RETURN; END IF;
  IF p_key IS NULL OR p_key !~ '^(gis_buildings/[0-9]{14}|osm/(way|relation)/[0-9]+)$' OR p_version IS NULL OR p_version < 1 THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::integer; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('building-settings:' || p_key, 0));
  SELECT * INTO v_old FROM public.building_settings s WHERE s.building_key = p_key AND s.version = p_version;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::integer; RETURN; END IF;
  SELECT max(s.version) INTO v_current FROM public.building_settings s WHERE s.building_key = p_key;
  INSERT INTO public.building_settings (building_key, version, settings, origin, identity, landmark_id, actor, agent_call, note)
    VALUES (p_key, v_current + 1, v_old.settings, 'restore', v_old.identity, v_old.landmark_id, p_actor, NULL, p_version || '판으로 되돌림');
  RETURN QUERY SELECT 'saved'::text, v_current + 1;
END;
$$;

CREATE FUNCTION record_building_search(p_actor uuid, p_landmark text, p_face text, p_round integer, p_step integer, p_queries text[], p_result text, p_call uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_rows integer;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_face IS NULL OR p_face NOT IN ('front', 'left', 'right', 'rear', 'roof', 'entrance', 'feature') OR p_round IS NULL OR p_round < 1
    OR p_step IS NULL OR p_step NOT BETWEEN 1 AND 7 OR p_queries IS NULL OR cardinality(p_queries) < 1
    OR p_result IS NULL OR p_result NOT IN ('found', 'none', 'blocked') THEN
    RETURN 'invalid';
  END IF;
  PERFORM 1 FROM public.building_landmarks WHERE landmark_id = p_landmark;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('building-search:' || p_landmark || ':' || p_face || ':' || p_round, 0));
  -- 같은 회차에서는 앞 단계를 기록한 뒤에 다음 단계를 기록한다.
  IF p_step > 1 AND NOT EXISTS (SELECT 1 FROM public.building_searches
      WHERE landmark_id = p_landmark AND face = p_face AND round = p_round AND step = p_step - 1) THEN
    RETURN 'step_skipped';
  END IF;
  INSERT INTO public.building_searches (landmark_id, face, round, step, queries, result, agent_call)
    VALUES (p_landmark, p_face, p_round, p_step, p_queries, p_result, p_call) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN CASE WHEN v_rows = 1 THEN 'recorded' ELSE 'unchanged' END;
END;
$$;

CREATE FUNCTION add_building_reference(
  p_actor uuid, p_landmark text, p_step integer, p_faces text[], p_url text, p_source_file text, p_title text, p_credit text, p_taken_on text,
  p_found_on date, p_query text, p_old_look boolean, p_camera jsonb, p_photo_key uuid, p_photo_sha256 bytea)
RETURNS TABLE (outcome text, reference_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::uuid; RETURN; END IF;
  IF p_faces IS NULL OR cardinality(p_faces) < 1
    OR NOT (p_faces <@ ARRAY['front', 'left', 'right', 'rear', 'roof', 'entrance', 'feature']) THEN
    RETURN QUERY SELECT 'invalid_face'::text, NULL::uuid; RETURN;
  END IF;
  IF p_step IS NULL OR p_step NOT BETWEEN 1 AND 7 OR p_title IS NULL OR char_length(btrim(p_title)) < 1 OR p_found_on IS NULL
    OR (p_url IS NULL AND p_source_file IS NULL) OR (p_url IS NOT NULL AND (p_url !~ '^https?://' OR char_length(p_url) > 2000))
    OR (p_photo_sha256 IS NOT NULL AND octet_length(p_photo_sha256) <> 32)
    OR (p_camera IS NOT NULL AND (jsonb_typeof(p_camera) <> 'object' OR octet_length(p_camera::text) > 2000)) THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid; RETURN;
  END IF;
  PERFORM 1 FROM public.building_landmarks WHERE landmark_id = p_landmark;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::uuid; RETURN; END IF;
  INSERT INTO public.building_references (landmark_id, step, faces, url, source_file, title, credit, taken_on, found_on, query, old_look, camera, photo_key, photo_sha256)
    VALUES (p_landmark, p_step, p_faces, p_url, p_source_file, btrim(p_title), p_credit, p_taken_on, p_found_on, p_query, coalesce(p_old_look, false), p_camera, p_photo_key, p_photo_sha256)
    RETURNING building_references.reference_id INTO v_id;
  RETURN QUERY SELECT 'added'::text, v_id;
END;
$$;

CREATE FUNCTION mark_reference_used(p_actor uuid, p_reference uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  UPDATE public.building_references SET state = 'used', unused_reason = NULL WHERE reference_id = p_reference;
  RETURN CASE WHEN FOUND THEN 'changed' ELSE 'not_found' END;
END;
$$;

CREATE FUNCTION mark_reference_unused(p_actor uuid, p_reference uuid, p_reason text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 4 AND 500 THEN RETURN 'reason_required'; END IF;
  UPDATE public.building_references SET state = 'unused', unused_reason = btrim(p_reason) WHERE reference_id = p_reference;
  RETURN CASE WHEN FOUND THEN 'changed' ELSE 'not_found' END;
END;
$$;

CREATE FUNCTION set_reference_camera(p_actor uuid, p_reference uuid, p_camera jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_camera IS NULL OR jsonb_typeof(p_camera) <> 'object' OR octet_length(p_camera::text) > 2000 THEN RETURN 'invalid'; END IF;
  UPDATE public.building_references SET camera = p_camera WHERE reference_id = p_reference;
  RETURN CASE WHEN FOUND THEN 'changed' ELSE 'not_found' END;
END;
$$;

CREATE FUNCTION record_building_model(p_actor uuid, p_hash text, p_landmark text, p_bytes integer, p_triangles integer, p_call uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_rows integer;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_hash IS NULL OR p_hash !~ '^[0-9a-f]{12}$' OR p_bytes IS NULL OR p_bytes < 1 OR p_bytes > 524288
    OR p_triangles IS NULL OR p_triangles NOT BETWEEN 1 AND 60000 OR p_call IS NULL THEN
    RETURN 'invalid';
  END IF;
  PERFORM 1 FROM public.building_landmarks WHERE landmark_id = p_landmark;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  INSERT INTO public.building_models (model_hash, landmark_id, bytes, triangles, agent_call)
    VALUES (p_hash, p_landmark, p_bytes, p_triangles, p_call) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN CASE WHEN v_rows = 1 THEN 'recorded' ELSE 'unchanged' END;
END;
$$;

CREATE FUNCTION record_building_comparison(
  p_actor uuid, p_landmark text, p_zone text, p_against text, p_reference uuid, p_image_key uuid, p_camera jsonb, p_settings_hash text, p_maker_call uuid)
RETURNS TABLE (outcome text, comparison_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::uuid; RETURN; END IF;
  IF p_zone IS NULL OR p_against IS NULL OR p_against NOT IN ('photo', 'gwangju', 'floor') OR ((p_against = 'photo') <> (p_reference IS NOT NULL))
    OR p_image_key IS NULL OR p_camera IS NULL OR jsonb_typeof(p_camera) <> 'object' OR octet_length(p_camera::text) > 2000
    OR p_settings_hash IS NULL OR p_settings_hash !~ '^[0-9a-f]{12}$' OR p_maker_call IS NULL THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid; RETURN;
  END IF;
  IF (p_landmark IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.building_landmarks WHERE landmark_id = p_landmark))
    OR (p_reference IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.building_references WHERE reference_id = p_reference)) THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid; RETURN;
  END IF;
  INSERT INTO public.building_comparisons (landmark_id, zone, against, reference_id, image_key, camera, settings_hash, maker_call)
    VALUES (p_landmark, p_zone, p_against, p_reference, p_image_key, p_camera, p_settings_hash, p_maker_call)
    RETURNING building_comparisons.comparison_id INTO v_id;
  RETURN QUERY SELECT 'recorded'::text, v_id;
END;
$$;

CREATE FUNCTION judge_building_comparison(p_actor uuid, p_comparison uuid, p_judge_call uuid, p_verdict text, p_items jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_maker uuid;
  v_judge uuid;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_judge_call IS NULL OR p_verdict IS NULL OR p_verdict NOT IN ('pass', 'fail')
    OR p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 OR octet_length(p_items::text) > 20000 THEN
    RETURN 'invalid';
  END IF;
  SELECT maker_call, judge_call INTO v_maker, v_judge FROM public.building_comparisons WHERE comparison_id = p_comparison FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_maker = p_judge_call THEN RETURN 'same_call'; END IF;
  IF v_judge IS NOT NULL THEN RETURN 'already_judged'; END IF;
  UPDATE public.building_comparisons SET judge_call = p_judge_call, verdict = p_verdict, items = p_items WHERE comparison_id = p_comparison;
  RETURN 'judged';
END;
$$;

CREATE FUNCTION publish_building_release(p_actor uuid, p_city text, p_manifest jsonb, p_based_on integer, p_origin text)
RETURNS TABLE (outcome text, release_revision integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_current integer;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::integer; RETURN; END IF;
  IF p_city IS NULL OR p_city !~ '^[a-z]+$' OR p_origin IS NULL OR p_origin NOT IN ('pipeline', 'operator', 'rollback')
    OR p_manifest IS NULL OR jsonb_typeof(p_manifest) <> 'object' OR octet_length(p_manifest::text) > 200000
    OR p_manifest -> 'v' IS DISTINCT FROM '1'::jsonb OR jsonb_typeof(p_manifest -> 'tiles') IS DISTINCT FROM 'object'
    OR (p_based_on IS NOT NULL AND p_based_on < 1) THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::integer; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('building-release:' || p_city, 0));
  SELECT max(r.revision) INTO v_current FROM public.building_releases r WHERE r.city = p_city;
  IF p_based_on IS DISTINCT FROM v_current THEN RETURN QUERY SELECT 'conflict'::text, v_current; RETURN; END IF;
  INSERT INTO public.building_releases (city, revision, manifest, based_on, origin, actor)
    VALUES (p_city, coalesce(v_current, 0) + 1, p_manifest, p_based_on, p_origin, p_actor);
  RETURN QUERY SELECT 'published'::text, coalesce(v_current, 0) + 1;
END;
$$;

-- 실제 사용 기록과 구역 결과는 DB 소유자(실행기)만 쓴다. 웹 역할에는 실행 권한을 주지 않는다.
CREATE FUNCTION record_building_use(p_city text, p_revision integer, p_key text, p_kind text, p_model text, p_fallback text, p_checks jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO public.building_use (city, revision, building_key, kind, model, fallback, checks)
    VALUES (p_city, p_revision, p_key, p_kind, p_model, p_fallback, p_checks)
  ON CONFLICT (city, revision, building_key) DO UPDATE
    SET kind = EXCLUDED.kind, model = EXCLUDED.model, fallback = EXCLUDED.fallback, checks = EXCLUDED.checks, recorded_at = clock_timestamp();
$$;

CREATE FUNCTION record_building_zone_result(p_run uuid, p_zone text, p_stage integer, p_check text, p_result text, p_summary jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO public.building_zone_results (run_id, zone, stage, check_id, result, summary)
    VALUES (p_run, p_zone, p_stage, p_check, p_result, p_summary)
  ON CONFLICT (run_id, zone, stage, check_id) DO UPDATE
    SET result = EXCLUDED.result, summary = EXCLUDED.summary, recorded_at = clock_timestamp();
$$;

REVOKE EXECUTE ON FUNCTION
  upsert_building_landmark(uuid,text,text,text,text,text,text,double precision,double precision,text[],jsonb,text[],text,text),
  save_building_settings(uuid,text,integer,jsonb,text,text,uuid,text,jsonb), restore_building_settings(uuid,text,integer),
  record_building_search(uuid,text,text,integer,integer,text[],text,uuid),
  add_building_reference(uuid,text,integer,text[],text,text,text,text,text,date,text,boolean,jsonb,uuid,bytea),
  mark_reference_used(uuid,uuid), mark_reference_unused(uuid,uuid,text), set_reference_camera(uuid,uuid,jsonb),
  record_building_model(uuid,text,text,integer,integer,uuid),
  record_building_comparison(uuid,text,text,text,uuid,uuid,jsonb,text,uuid), judge_building_comparison(uuid,uuid,uuid,text,jsonb),
  publish_building_release(uuid,text,jsonb,integer,text),
  record_building_use(text,integer,text,text,text,text,jsonb), record_building_zone_result(uuid,text,integer,text,text,jsonb)
FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (65);
