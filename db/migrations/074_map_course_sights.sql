-- 지도 코스의 판본에 행사와 명소의 고침 목록(sights)을 더하고 한 판본의 상한을 종류마다 둔다. 서울 관광코스(tours)와 이 목록은 200,000바이트, 게임모드 코스(argos)는 24,000바이트 그대로다.
-- 기존 행은 바꾸지 않는다. 값의 범위만 넓히므로 이전 코드와 함께 돈다. 073은 접은 변경의 번호라 비워 둔다.
-- 내용(content)의 칸은 src/shared/seoul-sights/contract.mjs의 형식이고, 게임은 DB가 아니라 저장소의 파일을 읽는다.

ALTER TABLE map_course_versions
  DROP CONSTRAINT map_course_versions_course_check,
  DROP CONSTRAINT map_course_versions_content_check,
  ADD CONSTRAINT map_course_versions_course_check CHECK (course IN ('argos', 'tours', 'sights')),
  ADD CONSTRAINT map_course_versions_content_check CHECK (jsonb_typeof(content) = 'object'
    AND octet_length(content::text) <= CASE course WHEN 'argos' THEN 24000 ELSE 200000 END);

-- 인자와 답이 070과 같아 실행 권한은 그대로 남는다.
CREATE OR REPLACE FUNCTION save_map_course(p_actor uuid, p_course text, p_base integer, p_content jsonb)
RETURNS TABLE (outcome text, saved_revision integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_current integer;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::integer; RETURN; END IF;
  IF p_course IS NULL OR p_course NOT IN ('argos', 'tours', 'sights') OR p_base IS NULL OR p_base < 0
    OR p_content IS NULL OR jsonb_typeof(p_content) <> 'object'
    OR octet_length(p_content::text) > CASE p_course WHEN 'argos' THEN 24000 ELSE 200000 END THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::integer; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('map-course:' || p_course, 0));
  SELECT coalesce(max(v.revision), 0) INTO v_current FROM public.map_course_versions v WHERE v.course = p_course;
  IF p_base <> v_current THEN RETURN QUERY SELECT 'conflict'::text, v_current; RETURN; END IF;
  INSERT INTO public.map_course_versions (course, revision, content, actor) VALUES (p_course, v_current + 1, p_content, p_actor);
  RETURN QUERY SELECT 'saved'::text, v_current + 1;
END;
$$;

INSERT INTO schema_migrations (version) VALUES (74);
