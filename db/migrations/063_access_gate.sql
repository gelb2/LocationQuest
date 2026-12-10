-- 사이트 접근 암호의 첫 판본, 접속 실패·잠금과 변경 기록을 더한다. 기존 행은 바꾸지 않는다.
-- 정본: OPERATOR-SECURITY-CANON.md#사이트-접근-암호

CREATE TABLE site_access_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  password_hash text NOT NULL CHECK (password_hash ~ '^s1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$'),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

INSERT INTO site_access_settings (password_hash) VALUES ('s1.sU_XWytlrd9wUUHACvdtuw.k_KfSUtGujk9jGNnCTVSrgc5_vGVargcXmZzt_CVm2I');

CREATE TABLE site_access_audit (
  audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  action text NOT NULL CHECK (action IN ('failed', 'locked', 'changed')),
  network bytea CHECK (octet_length(network) = 32),
  actor_id uuid REFERENCES accounts,
  version integer,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (CASE WHEN action = 'changed' THEN network IS NULL AND actor_id IS NOT NULL AND version IS NOT NULL
    ELSE network IS NOT NULL AND actor_id IS NULL AND version IS NULL END)
);
CREATE INDEX site_access_audit_by_time ON site_access_audit (occurred_at DESC, audit_id DESC);
CREATE INDEX site_access_audit_by_network ON site_access_audit (network, action, occurred_at DESC) WHERE network IS NOT NULL;

-- 암호 확인과 실패 기록을 같은 트랜잭션에서 처리하는 동안 접속 주소 잠금을 유지한다.
CREATE FUNCTION begin_site_access_attempt(p_network bytea)
RETURNS TABLE (version integer, password_hash text, retry_after integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_retry integer;
BEGIN
  IF p_network IS NULL OR octet_length(p_network) <> 32 THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('site-access:' || encode(p_network, 'hex'), 0));
  SELECT greatest(0, ceil(extract(epoch FROM max(a.occurred_at) + interval '15 minutes' - clock_timestamp())))::integer
    INTO v_retry
  FROM public.site_access_audit a
  WHERE a.network = p_network AND a.action = 'locked' AND a.occurred_at > statement_timestamp() - interval '15 minutes';

  RETURN QUERY SELECT s.version, CASE WHEN v_retry = 0 THEN s.password_hash END, v_retry
  FROM public.site_access_settings s;
END;
$$;

CREATE FUNCTION record_site_access_failure(p_network bytea) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
BEGIN
  INSERT INTO public.site_access_audit (network, action, occurred_at) VALUES (p_network, 'failed', v_now);
  IF (SELECT count(*) FROM public.site_access_audit
      WHERE network = p_network AND action = 'failed' AND occurred_at > v_now - interval '10 minutes') >= 5 THEN
    INSERT INTO public.site_access_audit (network, action, occurred_at) VALUES (p_network, 'locked', v_now);
  END IF;

  -- 접속 기록을 1년 보관한다. 다른 요청이 지우고 있는 행은 건너뛴다.
  DELETE FROM public.site_access_audit WHERE audit_id IN (
    SELECT audit_id FROM public.site_access_audit WHERE occurred_at < v_now - interval '1 year' AND network IS NOT NULL
    ORDER BY occurred_at, audit_id LIMIT 50 FOR UPDATE SKIP LOCKED
  );
END;
$$;

CREATE FUNCTION change_site_access_password(p_actor uuid, p_version integer, p_hash text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_version integer;
  v_now timestamptz;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN -1; END IF;
  UPDATE public.site_access_settings s
    SET password_hash = p_hash, version = s.version + 1, changed_at = clock_timestamp()
    WHERE s.singleton AND s.version = p_version
    RETURNING s.version, s.changed_at INTO v_version, v_now;
  IF NOT FOUND THEN RETURN 0; END IF;

  INSERT INTO public.site_access_audit (action, actor_id, version, occurred_at) VALUES ('changed', p_actor, v_version, v_now);
  RETURN v_version;
END;
$$;

-- 기존 필터를 적용하고 새 기록을 합친 뒤 한 페이지에 보여 줄 수를 제한한다.
ALTER FUNCTION list_operator_audit(uuid,text,uuid,text,timestamptz,timestamptz,timestamptz,text,integer)
  RENAME TO list_operator_audit_without_site_access;

CREATE FUNCTION list_operator_audit(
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
  ) e
  ORDER BY e.occurred_at DESC, e.row_key DESC LIMIT v_limit;
END;
$$;

REVOKE EXECUTE ON FUNCTION begin_site_access_attempt(bytea), record_site_access_failure(bytea),
  change_site_access_password(uuid,integer,text),
  list_operator_audit(uuid,text,uuid,text,timestamptz,timestamptz,timestamptz,text,integer),
  list_operator_audit_without_site_access(uuid,text,uuid,text,timestamptz,timestamptz,timestamptz,text,integer) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (63);
