-- MCP 기술 검토(2026-12-06)를 반영해 함수 두 개를 고치고 하나를 더한다. 표와 행은 바꾸지 않는다. 정본: USER-LLM-CANON.md#인가-서버
-- 승인: 이 컴퓨터의 HTTP 돌아갈 주소는 포트가 달라도 같은 주소로 본다(RFC 8252 7.3). 경로와 질의는 그대로 같아야 한다.
-- 갱신: 바로 앞에 쓴 갱신 토큰이 60초 안에 한 번 더 오면 연결을 끊지 않고 새 쌍을 준다(같은 앱이 동시에 갱신한 경우, RFC 9700 4.14.2).

CREATE OR REPLACE FUNCTION mcp_approve(p_account uuid, p_client text, p_resource text, p_scope text, p_redirect text, p_challenge text, p_code bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_grant uuid;
  v_port constant text := '^(http://(127\.0\.0\.1|localhost|\[::1\])):[0-9]+(/|$)';
BEGIN
  PERFORM 1 FROM public.accounts WHERE account_id = p_account AND closed_at IS NULL FOR NO KEY UPDATE;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.mcp_clients c, unnest(c.redirect_uris) AS registered (uri)
    WHERE c.client_id = p_client AND (registered.uri = p_redirect
      OR (registered.uri ~ v_port AND regexp_replace(registered.uri, v_port, '\1\3') = regexp_replace(p_redirect, v_port, '\1\3')))
  ) THEN
    RETURN false;
  END IF;
  DELETE FROM public.mcp_codes WHERE code_digest IN (
    SELECT code_digest FROM public.mcp_codes WHERE expires_at < clock_timestamp() - interval '1 day' LIMIT 100);
  DELETE FROM public.mcp_tokens WHERE token_digest IN (
    SELECT token_digest FROM public.mcp_tokens WHERE expires_at < clock_timestamp() - interval '1 day' LIMIT 100);
  UPDATE public.mcp_grants SET revoked_at = clock_timestamp()
  WHERE account_id = p_account AND client_id = p_client AND resource = p_resource AND revoked_at IS NULL;
  INSERT INTO public.mcp_grants (account_id, client_id, resource, scope) VALUES (p_account, p_client, p_resource, p_scope)
    RETURNING grant_id INTO v_grant;
  INSERT INTO public.mcp_codes (code_digest, grant_id, redirect_uri, code_challenge, expires_at)
    VALUES (p_code, v_grant, p_redirect, p_challenge, clock_timestamp() + interval '10 minutes');
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION mcp_refresh(
  p_refresh bytea, p_client text, p_resource text, p_access bytea, p_next bytea, p_access_seconds integer, p_refresh_seconds integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v record;
BEGIN
  SELECT t.grant_id, t.expires_at, t.used_at, g.client_id, g.resource, g.scope, g.revoked_at, a.closed_at
  INTO v FROM public.mcp_tokens t JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a USING (account_id)
  WHERE t.token_digest = p_refresh AND t.kind = 'refresh' FOR UPDATE OF t, g;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v.revoked_at IS NOT NULL OR v.closed_at IS NOT NULL OR v.client_id <> p_client OR v.resource <> p_resource THEN RETURN NULL; END IF;
  IF v.used_at IS NOT NULL THEN
    -- The latest spent refresh token, again within a minute: the same app refreshing twice at once. Anything else ends the grant.
    IF v.used_at < clock_timestamp() - interval '60 seconds' OR EXISTS (
      SELECT 1 FROM public.mcp_tokens later WHERE later.grant_id = v.grant_id AND later.kind = 'refresh' AND later.used_at > v.used_at) THEN
      UPDATE public.mcp_grants SET revoked_at = coalesce(revoked_at, clock_timestamp()) WHERE grant_id = v.grant_id;
      RETURN NULL;
    END IF;
  ELSIF v.expires_at <= clock_timestamp() THEN
    RETURN NULL;
  ELSE
    UPDATE public.mcp_tokens SET used_at = clock_timestamp() WHERE token_digest = p_refresh;
  END IF;
  INSERT INTO public.mcp_tokens (token_digest, grant_id, kind, expires_at) VALUES
    (p_access, v.grant_id, 'access', clock_timestamp() + make_interval(secs => p_access_seconds)),
    (p_next, v.grant_id, 'refresh', clock_timestamp() + make_interval(secs => p_refresh_seconds));
  RETURN v.scope;
END;
$$;

-- 내 기록의 AI 연결: 끝나지 않았고 유효한 토큰(쓸 수 있는 접근 토큰이나 아직 쓰지 않은 갱신 토큰)이나 아직 바꾸지 않은 10분짜리 승인 코드가 남은 연결.
-- 웹 역할은 토큰·코드 표를 읽지 못한다.
CREATE FUNCTION mcp_live_grants(p_account uuid) RETURNS TABLE (grant_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT g.grant_id FROM public.mcp_grants g WHERE g.account_id = p_account AND g.revoked_at IS NULL AND (EXISTS (
    SELECT 1 FROM public.mcp_tokens t WHERE t.grant_id = g.grant_id AND t.expires_at > clock_timestamp() AND (t.kind = 'access' OR t.used_at IS NULL))
    OR EXISTS (SELECT 1 FROM public.mcp_codes c WHERE c.grant_id = g.grant_id AND c.used_at IS NULL AND c.expires_at > clock_timestamp()))
$$;

REVOKE EXECUTE ON FUNCTION mcp_approve(uuid,text,text,text,text,text,bytea),
  mcp_refresh(bytea,text,text,bytea,bytea,integer,integer), mcp_live_grants(uuid) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (49);
