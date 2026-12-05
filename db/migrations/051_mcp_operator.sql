-- 운영 MCP(편집자의 AI 앱, 권한 cms:draft)와 MCP 기술 검토의 남은 항목: 연결의 절대 수명, 메타데이터 문서 클라이언트(CIMD), 도구 호출 기록.
-- 열 하나·표 하나·함수 네 개를 더하고 함수 다섯 개를 고친다. 기존 행은 바꾸지 않는다. 정본: USER-LLM-CANON.md#운영-mcp

-- An operator connection (cms:draft) ends 12 hours after approval; refreshing does not move it. A participant's grant has none.
ALTER TABLE mcp_grants ADD COLUMN expires_at timestamptz;

-- A client may also be named by the HTTPS address of its metadata document (CIMD). Its name and redirect addresses are the
-- document's, kept on each authorization request.
ALTER TABLE mcp_clients DROP CONSTRAINT mcp_clients_client_id_check;
ALTER TABLE mcp_clients ADD CONSTRAINT mcp_clients_client_id_check
  CHECK (client_id ~ '^lqc_[A-Za-z0-9_-]{32}$' OR (client_id ~ '^https://[^[:space:]#]+$' AND char_length(client_id) <= 300));
ALTER TABLE mcp_clients ADD COLUMN metadata_read_at timestamptz CHECK (metadata_read_at IS NULL OR client_id LIKE 'https://%');

CREATE FUNCTION mcp_keep_metadata_client(p_client text, p_name text, p_redirects text[]) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO public.mcp_clients (client_id, client_name, redirect_uris, metadata_read_at)
  SELECT p_client, p_name, p_redirects, clock_timestamp() WHERE p_client LIKE 'https://%'
  ON CONFLICT (client_id) DO UPDATE SET client_name = EXCLUDED.client_name, redirect_uris = EXCLUDED.redirect_uris,
    metadata_read_at = EXCLUDED.metadata_read_at
$$;

-- Approval. The operator scope needs an editorial role and a registered authenticator app here too (the web checks the app's code
-- of the last 30 minutes), and its grant gets the 12-hour end.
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
  IF p_scope = 'cms:draft' AND NOT EXISTS (
    SELECT 1 FROM public.account_roles r JOIN public.account_credentials c USING (account_id)
    WHERE r.account_id = p_account AND r.role IN ('quest_editor', 'quest_publisher') AND c.operator_ready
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

-- Tokens for a code, once, as in 042; no token outlives its grant's end. A token request without `resource` gets the grant's.
CREATE OR REPLACE FUNCTION mcp_exchange_code(
  p_code bytea, p_client text, p_redirect text, p_challenge text, p_resource text,
  p_access bytea, p_refresh bytea, p_access_seconds integer, p_refresh_seconds integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v record;
BEGIN
  SELECT c.grant_id, c.redirect_uri, c.code_challenge, c.expires_at, c.used_at, g.client_id, g.resource, g.scope, g.revoked_at,
    g.expires_at AS grant_ends, a.closed_at
  INTO v FROM public.mcp_codes c JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a USING (account_id)
  WHERE c.code_digest = p_code FOR UPDATE OF c, g;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v.used_at IS NOT NULL THEN
    UPDATE public.mcp_grants SET revoked_at = coalesce(revoked_at, clock_timestamp()) WHERE grant_id = v.grant_id;
    RETURN NULL;
  END IF;
  IF v.expires_at <= clock_timestamp() OR v.revoked_at IS NOT NULL OR v.closed_at IS NOT NULL OR v.client_id <> p_client
     OR v.redirect_uri <> p_redirect OR v.code_challenge <> p_challenge OR v.resource <> coalesce(p_resource, v.resource)
     OR v.grant_ends <= clock_timestamp() THEN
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

-- Refresh with rotation and the one-minute grace of 049; a grant past its end gives nothing, and new tokens end with it.
CREATE OR REPLACE FUNCTION mcp_refresh(
  p_refresh bytea, p_client text, p_resource text, p_access bytea, p_next bytea, p_access_seconds integer, p_refresh_seconds integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v record;
BEGIN
  SELECT t.grant_id, t.expires_at, t.used_at, g.client_id, g.resource, g.scope, g.revoked_at, g.expires_at AS grant_ends, a.closed_at
  INTO v FROM public.mcp_tokens t JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a USING (account_id)
  WHERE t.token_digest = p_refresh AND t.kind = 'refresh' FOR UPDATE OF t, g;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v.revoked_at IS NOT NULL OR v.closed_at IS NOT NULL OR v.client_id <> p_client OR v.resource <> coalesce(p_resource, v.resource)
     OR v.grant_ends <= clock_timestamp() THEN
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

-- The check of 042 with the grant's end, for the code still running.
CREATE OR REPLACE FUNCTION mcp_token_account(p_access bytea, p_resource text)
RETURNS TABLE (account_id uuid, scope text, client_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT g.account_id, g.scope, g.client_id FROM public.mcp_tokens t
  JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a ON a.account_id = g.account_id
  WHERE t.token_digest = p_access AND t.kind = 'access' AND t.expires_at > clock_timestamp()
    AND g.revoked_at IS NULL AND g.resource = p_resource AND a.closed_at IS NULL AND (g.expires_at IS NULL OR g.expires_at > clock_timestamp())
$$;

-- What the MCP endpoints check on every request, with the grant the call is recorded under.
CREATE FUNCTION mcp_token_grant(p_access bytea, p_resource text)
RETURNS TABLE (grant_id uuid, account_id uuid, scope text, client_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT g.grant_id, g.account_id, g.scope, g.client_id FROM public.mcp_tokens t
  JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a ON a.account_id = g.account_id
  WHERE t.token_digest = p_access AND t.kind = 'access' AND t.expires_at > clock_timestamp()
    AND g.revoked_at IS NULL AND g.resource = p_resource AND a.closed_at IS NULL AND (g.expires_at IS NULL OR g.expires_at > clock_timestamp())
$$;

-- Seconds left on an access token the server has just issued, for expires_in.
CREATE FUNCTION mcp_token_seconds(p_access bytea) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT greatest(0, ceil(extract(epoch FROM expires_at - clock_timestamp())))::integer FROM public.mcp_tokens
  WHERE token_digest = p_access AND kind = 'access'
$$;

-- My records lists a connection while it can still be used.
CREATE OR REPLACE FUNCTION mcp_live_grants(p_account uuid) RETURNS TABLE (grant_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT g.grant_id FROM public.mcp_grants g WHERE g.account_id = p_account AND g.revoked_at IS NULL
    AND (g.expires_at IS NULL OR g.expires_at > clock_timestamp()) AND (EXISTS (
    SELECT 1 FROM public.mcp_tokens t WHERE t.grant_id = g.grant_id AND t.expires_at > clock_timestamp() AND (t.kind = 'access' OR t.used_at IS NULL))
    OR EXISTS (SELECT 1 FROM public.mcp_codes c WHERE c.grant_id = g.grant_id AND c.used_at IS NULL AND c.expires_at > clock_timestamp()))
$$;

-- Tool calls: every call of the operator resource with its grant and client (a saved draft's row is written in the save's own
-- transaction), and the refusals and failures of the participant resource without the account. No arguments or text are kept.
CREATE TABLE mcp_tool_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource text NOT NULL CHECK (resource IN ('participant', 'operator')),
  tool text NOT NULL CHECK (tool ~ '^[a-z_]{1,40}$'),
  outcome text NOT NULL CHECK (outcome IN ('ok', 'refused', 'failed')),
  code text CHECK (code ~ '^[A-Z_]{1,40}$'),
  client_id text NOT NULL REFERENCES mcp_clients,
  grant_id uuid REFERENCES mcp_grants,
  account_id uuid REFERENCES accounts,
  draft_id uuid,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((resource = 'operator') = (grant_id IS NOT NULL AND account_id IS NOT NULL)),
  CHECK (resource = 'operator' OR outcome <> 'ok')
);
CREATE INDEX mcp_tool_events_by_time ON mcp_tool_events (created_at DESC);

-- The web role writes events only through this. An operator event must name a grant of that account and client. Rows older than a
-- year go, a hundred at a time, as operator_access keeps a year.
CREATE FUNCTION record_mcp_tool_event(p_resource text, p_tool text, p_outcome text, p_code text, p_client text, p_grant uuid,
  p_account uuid, p_draft uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF p_resource = 'operator' AND NOT EXISTS (
    SELECT 1 FROM public.mcp_grants WHERE grant_id = p_grant AND account_id = p_account AND client_id = p_client) THEN
    RETURN false;
  END IF;
  DELETE FROM public.mcp_tool_events WHERE event_id IN (
    SELECT event_id FROM public.mcp_tool_events WHERE created_at < clock_timestamp() - interval '1 year' LIMIT 100);
  INSERT INTO public.mcp_tool_events (resource, tool, outcome, code, client_id, grant_id, account_id, draft_id)
  VALUES (p_resource, p_tool, p_outcome, p_code, p_client, CASE WHEN p_resource = 'operator' THEN p_grant END,
    CASE WHEN p_resource = 'operator' THEN p_account END, p_draft);
  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION mcp_keep_metadata_client(text,text,text[]), mcp_token_grant(bytea,text), mcp_token_seconds(bytea),
  record_mcp_tool_event(text,text,text,text,text,uuid,uuid,uuid) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (51);
