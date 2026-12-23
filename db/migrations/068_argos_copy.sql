-- 아르고스 전투의 뉴스·무전 문구를 운영 화면에서 고치고 더하는 저장소: 문구별 판본과 내보낸 기록. 새 표와 함수만 더하고 기존 행은 바꾸지 않는다.
-- 내용(content)의 칸은 src/shared/argos-copy/contract.mjs의 형식이고, 게임은 DB가 아니라 내보낸 파일을 읽는다. 쓰기는 함수로만 한다.

CREATE TABLE argos_copy_versions (
  item_id text NOT NULL CHECK (item_id ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
  version integer NOT NULL CHECK (version >= 1),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object' AND octet_length(content::text) <= 24000),
  status text NOT NULL CHECK (status IN ('pending', 'approved')),
  origin text NOT NULL CHECK (origin IN ('operator', 'upload', 'approve', 'restore')),
  actor uuid NOT NULL REFERENCES accounts, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (item_id, version));

CREATE TABLE argos_copy_releases (
  revision integer PRIMARY KEY CHECK (revision >= 1), item_count integer NOT NULL CHECK (item_count >= 0),
  actor uuid NOT NULL REFERENCES accounts, created_at timestamptz NOT NULL DEFAULT clock_timestamp());

-- p_rows: [{id, base, status, content}]. base는 화면이 읽은 판본이다(새 문구는 0). 한 줄이라도 어긋나면 아무 줄도 저장하지 않는다.
CREATE FUNCTION save_argos_copy(p_actor uuid, p_origin text, p_rows jsonb)
RETURNS TABLE (outcome text, item text, saved_version integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_item text;
  v_current integer;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::text, NULL::integer; RETURN; END IF;
  IF p_origin IS NULL OR p_origin NOT IN ('operator', 'upload', 'approve', 'restore')
    OR p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 500 THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::text, NULL::integer; RETURN;
  END IF;
  SELECT coalesce(r.value ->> 'id', '') INTO v_item FROM jsonb_array_elements(p_rows) r
   WHERE jsonb_typeof(r.value) <> 'object'
     OR coalesce(r.value ->> 'id', '') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'
     OR coalesce(r.value ->> 'base', '') !~ '^[0-9]{1,9}$'
     OR coalesce(r.value ->> 'status', '') NOT IN ('pending', 'approved')
     OR jsonb_typeof(r.value -> 'content') IS DISTINCT FROM 'object'
     OR coalesce(r.value -> 'content' ->> 'situation', '') !~ '^[A-Za-z0-9_]{1,40}$'
     OR coalesce(r.value -> 'content' ->> 'genre', 'news') NOT IN ('news', 'unit', 'place')
     OR octet_length((r.value -> 'content')::text) > 24000
   LIMIT 1;
  IF FOUND THEN RETURN QUERY SELECT 'invalid'::text, v_item, NULL::integer; RETURN; END IF;
  IF (SELECT count(*) <> count(DISTINCT r.value ->> 'id') FROM jsonb_array_elements(p_rows) r) THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::text, NULL::integer; RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('argos-copy', 0));
  SELECT r.value ->> 'id', coalesce(v.version, 0) INTO v_item, v_current
    FROM jsonb_array_elements(p_rows) r
    LEFT JOIN LATERAL (SELECT max(a.version) AS version FROM public.argos_copy_versions a WHERE a.item_id = r.value ->> 'id') v ON true
   WHERE (r.value ->> 'base')::integer <> coalesce(v.version, 0)
   LIMIT 1;
  IF FOUND THEN RETURN QUERY SELECT 'conflict'::text, v_item, v_current; RETURN; END IF;
  IF (SELECT count(*) FROM (SELECT a.item_id FROM public.argos_copy_versions a
        UNION SELECT r.value ->> 'id' FROM jsonb_array_elements(p_rows) r) every_item) > 3000 THEN
    RETURN QUERY SELECT 'limit'::text, NULL::text, NULL::integer; RETURN;
  END IF;

  RETURN QUERY
  WITH saved AS (
    INSERT INTO public.argos_copy_versions (item_id, version, content, status, origin, actor)
    SELECT r.value ->> 'id', (r.value ->> 'base')::integer + 1, r.value -> 'content', r.value ->> 'status', p_origin, p_actor
      FROM jsonb_array_elements(p_rows) r
    RETURNING argos_copy_versions.item_id, argos_copy_versions.version)
  SELECT 'saved'::text, saved.item_id, saved.version FROM saved;
END;
$$;

CREATE FUNCTION record_argos_copy_release(p_actor uuid, p_based_on integer, p_items integer)
RETURNS TABLE (outcome text, release_revision integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_current integer;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::integer; RETURN; END IF;
  IF p_based_on IS NULL OR p_based_on < 0 OR p_items IS NULL OR p_items < 0 THEN RETURN QUERY SELECT 'invalid'::text, NULL::integer; RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('argos-copy-release', 0));
  SELECT coalesce(max(r.revision), 0) INTO v_current FROM public.argos_copy_releases r;
  IF p_based_on <> v_current THEN RETURN QUERY SELECT 'conflict'::text, v_current; RETURN; END IF;
  INSERT INTO public.argos_copy_releases (revision, item_count, actor) VALUES (v_current + 1, p_items, p_actor);
  RETURN QUERY SELECT 'published'::text, v_current + 1;
END;
$$;

REVOKE EXECUTE ON FUNCTION save_argos_copy(uuid,text,jsonb), record_argos_copy_release(uuid,integer,integer) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (68);
