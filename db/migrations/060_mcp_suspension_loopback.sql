-- MCP 규약·AI 앱 연결 점검(2026-12-07): 이용 정지된 회원(058)의 MCP 토큰·갱신·새 승인을 막고, 정지하면 그 회원의 AI 연결을 끊는다.
-- 포트 없이 적은 루프백 돌아갈 주소(Claude Code의 클라이언트 문서 `http://localhost/callback`)는 요청의 포트와 관계없이 맞춘다(RFC 8252 7.3).
-- 정본: USER-LLM-CANON.md#인가-서버 · 이전 코드와 함께 돈다: 함수 여섯 개의 본문만 바꾼다. 표와 행은 바꾸지 않는다.

-- 057's approval: the account must be open and not suspended, and a loopback address registered without a port matches any port.
CREATE OR REPLACE FUNCTION mcp_approve(p_account uuid, p_client text, p_resource text, p_scope text, p_redirect text, p_challenge text, p_code bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_grant uuid;
  v_port constant text := '^(http://(127\.0\.0\.1|localhost|\[::1\]))(:[0-9]+)?(/|$)';
BEGIN
  PERFORM 1 FROM public.accounts WHERE account_id = p_account AND closed_at IS NULL AND suspended_at IS NULL FOR NO KEY UPDATE;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.mcp_clients c, unnest(c.redirect_uris) AS registered (uri)
    WHERE c.client_id = p_client AND (registered.uri = p_redirect
      OR (registered.uri ~ v_port AND regexp_replace(registered.uri, v_port, '\1\4') = regexp_replace(p_redirect, v_port, '\1\4')))
  ) THEN
    RETURN false;
  END IF;
  IF p_scope = 'cms:draft' AND NOT EXISTS (
    SELECT 1 FROM public.account_roles r JOIN public.operator_accounts o USING (account_id)
    WHERE r.account_id = p_account AND r.role IN ('quest_editor', 'quest_publisher')
  ) THEN
    RETURN false;
  END IF;
  DELETE FROM public.mcp_codes WHERE code_digest IN (
    SELECT code_digest FROM public.mcp_codes WHERE expires_at < clock_timestamp() - interval '1 day' LIMIT 100);
  DELETE FROM public.mcp_tokens WHERE token_digest IN (
    SELECT token_digest FROM public.mcp_tokens WHERE expires_at < clock_timestamp() - interval '1 day' LIMIT 100);
  UPDATE public.mcp_grants SET revoked_at = clock_timestamp()
  WHERE account_id = p_account AND client_id = p_client AND resource = p_resource AND revoked_at IS NULL;
  INSERT INTO public.mcp_grants (account_id, client_id, resource, scope, expires_at)
    VALUES (p_account, p_client, p_resource, p_scope, CASE WHEN p_scope = 'cms:draft' THEN clock_timestamp() + interval '12 hours' END)
    RETURNING grant_id INTO v_grant;
  INSERT INTO public.mcp_codes (code_digest, grant_id, redirect_uri, code_challenge, expires_at)
    VALUES (p_code, v_grant, p_redirect, p_challenge, clock_timestamp() + interval '10 minutes');
  RETURN true;
END;
$$;

-- 051's code exchange; a suspended account gets nothing.
CREATE OR REPLACE FUNCTION mcp_exchange_code(
  p_code bytea, p_client text, p_redirect text, p_challenge text, p_resource text,
  p_access bytea, p_refresh bytea, p_access_seconds integer, p_refresh_seconds integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v record;
BEGIN
  SELECT c.grant_id, c.redirect_uri, c.code_challenge, c.expires_at, c.used_at, g.client_id, g.resource, g.scope, g.revoked_at,
    g.expires_at AS grant_ends, a.closed_at, a.suspended_at
  INTO v FROM public.mcp_codes c JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a USING (account_id)
  WHERE c.code_digest = p_code FOR UPDATE OF c, g;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v.used_at IS NOT NULL THEN
    UPDATE public.mcp_grants SET revoked_at = coalesce(revoked_at, clock_timestamp()) WHERE grant_id = v.grant_id;
    RETURN NULL;
  END IF;
  IF v.expires_at <= clock_timestamp() OR v.revoked_at IS NOT NULL OR v.closed_at IS NOT NULL OR v.suspended_at IS NOT NULL
     OR v.client_id <> p_client OR v.redirect_uri <> p_redirect OR v.code_challenge <> p_challenge
     OR v.resource <> coalesce(p_resource, v.resource) OR v.grant_ends <= clock_timestamp() THEN
    RETURN NULL;
  END IF;
  UPDATE public.mcp_codes SET used_at = clock_timestamp() WHERE code_digest = p_code;
  INSERT INTO public.mcp_tokens (token_digest, grant_id, kind, expires_at)
    VALUES (p_access, v.grant_id, 'access', least(clock_timestamp() + make_interval(secs => p_access_seconds), v.grant_ends));
  IF p_refresh IS NOT NULL THEN
    INSERT INTO public.mcp_tokens (token_digest, grant_id, kind, expires_at)
      VALUES (p_refresh, v.grant_id, 'refresh', least(clock_timestamp() + make_interval(secs => p_refresh_seconds), v.grant_ends));
  END IF;
  RETURN v.scope;
END;
$$;

-- 051's refresh with rotation and the one-minute grace; a suspended account gets nothing.
CREATE OR REPLACE FUNCTION mcp_refresh(
  p_refresh bytea, p_client text, p_resource text, p_access bytea, p_next bytea, p_access_seconds integer, p_refresh_seconds integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v record;
BEGIN
  SELECT t.grant_id, t.expires_at, t.used_at, g.client_id, g.resource, g.scope, g.revoked_at, g.expires_at AS grant_ends,
    a.closed_at, a.suspended_at
  INTO v FROM public.mcp_tokens t JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a USING (account_id)
  WHERE t.token_digest = p_refresh AND t.kind = 'refresh' FOR UPDATE OF t, g;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v.revoked_at IS NOT NULL OR v.closed_at IS NOT NULL OR v.suspended_at IS NOT NULL OR v.client_id <> p_client
     OR v.resource <> coalesce(p_resource, v.resource) OR v.grant_ends <= clock_timestamp() THEN
    RETURN NULL;
  END IF;
  IF v.used_at IS NOT NULL THEN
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
    (p_access, v.grant_id, 'access', least(clock_timestamp() + make_interval(secs => p_access_seconds), v.grant_ends)),
    (p_next, v.grant_id, 'refresh', least(clock_timestamp() + make_interval(secs => p_refresh_seconds), v.grant_ends));
  RETURN v.scope;
END;
$$;

-- The checks of 051 on every MCP request; a suspended account's token is refused like a closed one's.
CREATE OR REPLACE FUNCTION mcp_token_account(p_access bytea, p_resource text)
RETURNS TABLE (account_id uuid, scope text, client_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT g.account_id, g.scope, g.client_id FROM public.mcp_tokens t
  JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a ON a.account_id = g.account_id
  WHERE t.token_digest = p_access AND t.kind = 'access' AND t.expires_at > clock_timestamp()
    AND g.revoked_at IS NULL AND g.resource = p_resource AND a.closed_at IS NULL AND a.suspended_at IS NULL
    AND (g.expires_at IS NULL OR g.expires_at > clock_timestamp())
$$;

CREATE OR REPLACE FUNCTION mcp_token_grant(p_access bytea, p_resource text)
RETURNS TABLE (grant_id uuid, account_id uuid, scope text, client_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT g.grant_id, g.account_id, g.scope, g.client_id FROM public.mcp_tokens t
  JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a ON a.account_id = g.account_id
  WHERE t.token_digest = p_access AND t.kind = 'access' AND t.expires_at > clock_timestamp()
    AND g.revoked_at IS NULL AND g.resource = p_resource AND a.closed_at IS NULL AND a.suspended_at IS NULL
    AND (g.expires_at IS NULL OR g.expires_at > clock_timestamp())
$$;

-- 058's suspension also ends the member's AI connections, as it ends the sessions; lifting it does not bring them back.
CREATE OR REPLACE FUNCTION change_account_suspension(p_actor uuid, p_account uuid, p_suspend boolean, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_suspended timestamptz;
BEGIN
  IF p_suspend IS NULL OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN RETURN 'invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin') THEN RETURN 'forbidden'; END IF;
  IF EXISTS (SELECT 1 FROM public.operator_accounts WHERE account_id = p_account) THEN RETURN 'operator'; END IF;
  SELECT suspended_at INTO v_suspended FROM public.accounts WHERE account_id = p_account FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF (v_suspended IS NOT NULL) = p_suspend THEN RETURN 'unchanged'; END IF;
  UPDATE public.accounts SET suspended_at = CASE WHEN p_suspend THEN clock_timestamp() END WHERE account_id = p_account;
  IF p_suspend THEN
    DELETE FROM public.participant_web_sessions WHERE account_id = p_account;
    UPDATE public.mcp_grants SET revoked_at = clock_timestamp() WHERE account_id = p_account AND revoked_at IS NULL;
  END IF;
  INSERT INTO public.account_suspension_audit (account_id, actor_id, suspended, reason) VALUES (p_account, p_actor, p_suspend, btrim(p_reason));
  RETURN 'changed';
END;
$$;

INSERT INTO schema_migrations (version) VALUES (60);
