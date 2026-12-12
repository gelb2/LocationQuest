-- 접근 암호 시도에 전체 상한을 더한다. 접속 주소마다 5번 한도는 주소를 바꿔 가며 우회할 수 있어서, 모든 주소의 최근 10분 실패가 30번이면 실패가 10분 창을 벗어날 때까지 새 시도를 받지 않는다.
-- 함수의 인자와 결과는 063과 같아서 이전 코드와 함께 돈다. 정본: OPERATOR-SECURITY-CANON.md#사이트-접근-암호 · 기록: records/SECURITY-PROBE-20261213.md

CREATE OR REPLACE FUNCTION begin_site_access_attempt(p_network bytea)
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

  -- 모든 주소의 최근 실패 30번 가운데 가장 이른 것이 10분 창을 벗어날 때까지 기다리게 한다. 잠긴 동안의 시도는 실패로 세지 않는다.
  IF v_retry = 0 THEN
    SELECT CASE WHEN count(*) >= 30 THEN greatest(1, ceil(extract(epoch FROM min(recent.occurred_at) + interval '10 minutes' - clock_timestamp())))::integer ELSE 0 END
      INTO v_retry
    FROM (SELECT a.occurred_at FROM public.site_access_audit a
          WHERE a.action = 'failed' AND a.occurred_at > clock_timestamp() - interval '10 minutes'
          ORDER BY a.occurred_at DESC LIMIT 30) recent;
  END IF;

  RETURN QUERY SELECT s.version, CASE WHEN v_retry = 0 THEN s.password_hash END, v_retry
  FROM public.site_access_settings s;
END;
$$;

REVOKE EXECUTE ON FUNCTION begin_site_access_attempt(bytea) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (64);
