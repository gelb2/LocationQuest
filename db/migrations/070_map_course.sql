-- 게임모드의 길·웨이브와 서울 관광코스 목록을 운영 화면에서 고치는 저장소. 새 표와 함수만 더하고 기존 행은 바꾸지 않는다.
-- 내용(content)의 칸은 src/shared/argos-course/contract.mjs, src/shared/seoul-tours/contract.mjs의 형식이고, 게임은 DB가 아니라 저장소의 파일을 읽는다.

CREATE TABLE map_course_versions (
  course text NOT NULL CHECK (course IN ('argos', 'tours')),
  revision integer NOT NULL CHECK (revision >= 1),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object' AND octet_length(content::text) <= 24000),
  actor uuid NOT NULL REFERENCES accounts, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (course, revision));

-- p_base는 화면이 읽은 판본이다(저장한 적이 없으면 0). 서버는 이 함수를 부른 트랜잭션 안에서 저장소 파일을 바꾼다.
CREATE FUNCTION save_map_course(p_actor uuid, p_course text, p_base integer, p_content jsonb)
RETURNS TABLE (outcome text, saved_revision integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_current integer;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::integer; RETURN; END IF;
  IF p_course IS NULL OR p_course NOT IN ('argos', 'tours') OR p_base IS NULL OR p_base < 0
    OR p_content IS NULL OR jsonb_typeof(p_content) <> 'object' OR octet_length(p_content::text) > 24000 THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::integer; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('map-course:' || p_course, 0));
  SELECT coalesce(max(v.revision), 0) INTO v_current FROM public.map_course_versions v WHERE v.course = p_course;
  IF p_base <> v_current THEN RETURN QUERY SELECT 'conflict'::text, v_current; RETURN; END IF;
  INSERT INTO public.map_course_versions (course, revision, content, actor) VALUES (p_course, v_current + 1, p_content, p_actor);
  RETURN QUERY SELECT 'saved'::text, v_current + 1;
END;
$$;

REVOKE EXECUTE ON FUNCTION save_map_course(uuid,text,integer,jsonb) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (70);
