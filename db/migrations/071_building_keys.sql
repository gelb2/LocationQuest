-- 서울 지도의 건물 번호 세 종류를 모두 받는다. 065는 gis_buildings와 osm만 받아, 수치지도에만 있는 건물(ngii/)의 설정을 저장하지 못했다.
-- 이전 코드와 함께 돈다: 번호 검사를 is_building_key 하나로 모으고, 표의 검사 식과 함수 셋의 검사만 그것으로 바꾼다. 함수의 인수·결과·권한은 그대로다. 행은 바꾸지 않는다.
-- 식은 src/shared/buildings/contract.mjs의 BUILDING_KEY와 같다(contract.test.mjs가 대조한다).

CREATE FUNCTION is_building_key(p_key text) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = pg_catalog, pg_temp
  AS $$ SELECT p_key ~ '^(gis_buildings/[0-9]{14}|osm/(way|relation)/[0-9]+|ngii/(B0010000[0-9A-Z]{9}|row[0-9]+))$' $$;

ALTER TABLE building_settings DROP CONSTRAINT building_settings_building_key_check,
  ADD CONSTRAINT building_settings_building_key_check CHECK (public.is_building_key(building_key));

CREATE OR REPLACE FUNCTION upsert_building_landmark(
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
    OR EXISTS (SELECT 1 FROM unnest(p_keys) k WHERE NOT public.is_building_key(k)) THEN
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

CREATE OR REPLACE FUNCTION save_building_settings(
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
  IF p_key IS NULL OR NOT public.is_building_key(p_key)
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

CREATE OR REPLACE FUNCTION restore_building_settings(p_actor uuid, p_key text, p_version integer)
RETURNS TABLE (outcome text, saved_version integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_current integer;
  v_old public.building_settings;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::integer; RETURN; END IF;
  IF p_key IS NULL OR NOT public.is_building_key(p_key) OR p_version IS NULL OR p_version < 1 THEN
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

REVOKE ALL ON FUNCTION is_building_key(text) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (71);
