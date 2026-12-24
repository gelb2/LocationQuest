-- 변경·접속 기록에 아르고스 문구(저장·내보내기)와 건물(운영자가 고친 설정·발행)을 더한다. 정본: OPERATOR-SECURITY-CANON.md#변경접속-기록
-- 이전 코드와 함께 돈다: 인덱스 하나를 만들고 list_operator_audit의 본문만 바꾼다(063의 본문에 두 종류를 이어 붙였고 인수·결과·권한은 그대로다). 행은 바꾸지 않는다.

CREATE INDEX building_settings_by_operator ON building_settings (created_at DESC) WHERE origin IN ('operator', 'restore');

CREATE OR REPLACE FUNCTION list_operator_audit(
  p_actor uuid, p_kind text, p_who uuid, p_target text, p_from timestamptz, p_until timestamptz,
  p_before_at timestamptz, p_before_key text, p_limit integer
) RETURNS TABLE (occurred_at timestamptz, row_key text, kind text, actor_id uuid, actor_name text, subject text,
  target_id text, detail text, flag boolean, reason text, network text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 201);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin') THEN RETURN; END IF;
  RETURN QUERY
  SELECT * FROM (
    SELECT * FROM public.list_operator_audit_without_site_access(
      p_actor, p_kind, p_who, p_target, p_from, p_until, p_before_at, p_before_key, v_limit)
    UNION ALL
    (SELECT a.occurred_at, 'sitegate:' || a.audit_id, 'sitegate', a.actor_id, public.account_name(a.actor_id),
       '접근 암호', NULL, a.action, NULL, CASE WHEN a.version IS NOT NULL THEN '판본 ' || a.version END,
       encode(substring(a.network FROM 1 FOR 4), 'hex')
     FROM public.site_access_audit a
     WHERE p_kind IN ('all', 'sitegate') AND (p_who IS NULL OR a.actor_id = p_who)
       AND (p_target IS NULL OR strpos('접근 암호', p_target) > 0)
       AND a.occurred_at >= coalesce(p_from, '-infinity') AND a.occurred_at < coalesce(p_until, 'infinity')
       AND (a.network IS NULL OR a.occurred_at >= statement_timestamp() - interval '1 year')
       AND (a.occurred_at, 'sitegate:' || a.audit_id) < (coalesce(p_before_at, 'infinity'), coalesce(p_before_key, ''))
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT c.created_at, 'copy:' || md5(c.item_id) || ':' || c.version, 'copy', c.actor, public.account_name(c.actor),
       c.item_id || ' · ' || c.version || '번 판본', c.item_id, c.origin || ' ' || c.status, coalesce((c.content ->> 'deleted')::boolean, false), NULL, NULL
     FROM public.argos_copy_versions c
     WHERE p_kind IN ('all', 'copy') AND (p_who IS NULL OR c.actor = p_who)
       AND (p_target IS NULL OR strpos(c.item_id || ' · ' || c.version || '번 판본', p_target) > 0)
       AND c.created_at >= coalesce(p_from, '-infinity') AND c.created_at < coalesce(p_until, 'infinity')
       AND (c.created_at, 'copy:' || md5(c.item_id) || ':' || c.version) < (coalesce(p_before_at, 'infinity'), coalesce(p_before_key, ''))
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT r.created_at, 'copy:' || r.revision, 'copy', r.actor, public.account_name(r.actor),
       r.revision || '번째 내보내기 · 기본과 다른 문구 ' || r.item_count || '개', NULL, 'publish', NULL, NULL, NULL
     FROM public.argos_copy_releases r
     WHERE p_kind IN ('all', 'copy') AND (p_who IS NULL OR r.actor = p_who)
       AND (p_target IS NULL OR strpos(r.revision || '번째 내보내기 · 기본과 다른 문구 ' || r.item_count || '개', p_target) > 0)
       AND r.created_at >= coalesce(p_from, '-infinity') AND r.created_at < coalesce(p_until, 'infinity')
       AND (r.created_at, 'copy:' || r.revision) < (coalesce(p_before_at, 'infinity'), coalesce(p_before_key, ''))
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT s.created_at, 'building:' || md5(s.building_key) || ':' || s.version, 'building', s.actor, public.account_name(s.actor),
       coalesce(l.name || ' · ', '') || s.building_key || ' · ' || s.version || '번 판본', s.building_key, s.origin, NULL, s.note, NULL
     FROM public.building_settings s
     LEFT JOIN public.building_landmarks l ON l.landmark_id = s.landmark_id
     WHERE p_kind IN ('all', 'building') AND (p_who IS NULL OR s.actor = p_who) AND s.origin IN ('operator', 'restore')
       AND (p_target IS NULL OR strpos(coalesce(l.name || ' · ', '') || s.building_key || ' · ' || s.version || '번 판본', p_target) > 0)
       AND s.created_at >= coalesce(p_from, '-infinity') AND s.created_at < coalesce(p_until, 'infinity')
       AND (s.created_at, 'building:' || md5(s.building_key) || ':' || s.version) < (coalesce(p_before_at, 'infinity'), coalesce(p_before_key, ''))
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT b.created_at, 'building:' || md5(b.city) || ':' || b.revision, 'building', b.actor, public.account_name(b.actor),
       '지도 ' || b.revision || '번째 발행', NULL, 'publish ' || b.origin, NULL, NULL, NULL
     FROM public.building_releases b
     WHERE p_kind IN ('all', 'building') AND (p_who IS NULL OR b.actor = p_who)
       AND (p_target IS NULL OR strpos('지도 ' || b.revision || '번째 발행', p_target) > 0)
       AND b.created_at >= coalesce(p_from, '-infinity') AND b.created_at < coalesce(p_until, 'infinity')
       AND (b.created_at, 'building:' || md5(b.city) || ':' || b.revision) < (coalesce(p_before_at, 'infinity'), coalesce(p_before_key, ''))
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
  ) e
  ORDER BY e.occurred_at DESC, e.row_key DESC LIMIT v_limit;
END;
$$;

INSERT INTO schema_migrations (version) VALUES (69);
