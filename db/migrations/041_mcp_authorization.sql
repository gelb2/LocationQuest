-- 참가자 AI가 MCP로 미션을 읽도록 게임 계정 DB에 OAuth 인가 서버를 둔다. 표 네 개와 함수를 더한다. 기존 행은 바꾸지 않는다.
-- 토큰과 인가 코드는 SHA-256만 저장한다. 정본: USER-LLM-CANON.md#인가-서버

-- Clients an AI host registered for itself (RFC 7591). Public clients: no secret, exact redirect addresses.
CREATE TABLE mcp_clients (
  client_id text PRIMARY KEY CHECK (client_id ~ '^lqc_[A-Za-z0-9_-]{32}$'),
  client_name text NOT NULL CHECK (char_length(client_name) BETWEEN 1 AND 100),
  redirect_uris text[] NOT NULL CHECK (cardinality(redirect_uris) BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- A participant's approval of one client for one resource and scope. Approving again replaces the earlier one.
CREATE TABLE mcp_grants (
  grant_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts,
  client_id text NOT NULL REFERENCES mcp_clients,
  resource text NOT NULL CHECK (char_length(resource) BETWEEN 1 AND 300),
  scope text NOT NULL CHECK (scope ~ '^[a-z]+:[a-z]+( [a-z]+:[a-z]+)*$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  revoked_at timestamptz
);
CREATE INDEX mcp_grants_by_account ON mcp_grants (account_id, created_at DESC);

CREATE TABLE mcp_codes (
  code_digest bytea PRIMARY KEY CHECK (octet_length(code_digest) = 32),
  grant_id uuid NOT NULL REFERENCES mcp_grants,
  redirect_uri text NOT NULL,
  code_challenge text NOT NULL CHECK (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE TABLE mcp_tokens (
  token_digest bytea PRIMARY KEY CHECK (octet_length(token_digest) = 32),
  grant_id uuid NOT NULL REFERENCES mcp_grants,
  kind text NOT NULL CHECK (kind IN ('access', 'refresh')),
  expires_at timestamptz NOT NULL,
  used_at timestamptz CHECK (used_at IS NULL OR kind = 'refresh')
);
CREATE INDEX mcp_tokens_by_grant ON mcp_tokens (grant_id);

CREATE FUNCTION mcp_register_client(p_client text, p_name text, p_redirects text[]) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO public.mcp_clients (client_id, client_name, redirect_uris) VALUES (p_client, p_name, p_redirects)
$$;

-- Approval: a 10-minute code for a new grant. Earlier grants of the same account, client and resource end, and so do their tokens.
-- Codes and tokens expired a day ago go, a hundred at a time.
CREATE FUNCTION mcp_approve(p_account uuid, p_client text, p_resource text, p_scope text, p_redirect text, p_challenge text, p_code bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_grant uuid;
BEGIN
  PERFORM 1 FROM public.accounts WHERE account_id = p_account AND closed_at IS NULL FOR NO KEY UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.mcp_clients WHERE client_id = p_client AND p_redirect = ANY (redirect_uris)) THEN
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

-- Tokens for a code, once. A code presented again ends its grant: someone else may have used it first (OAuth 2.1 4.1.3).
-- p_challenge is the S256 of the verifier the client sent.
CREATE FUNCTION mcp_exchange_code(
  p_code bytea, p_client text, p_redirect text, p_challenge text, p_resource text,
  p_access bytea, p_refresh bytea, p_access_seconds integer, p_refresh_seconds integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v record;
BEGIN
  SELECT c.grant_id, c.redirect_uri, c.code_challenge, c.expires_at, c.used_at, g.client_id, g.resource, g.scope, g.revoked_at, a.closed_at
  INTO v FROM public.mcp_codes c JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a USING (account_id)
  WHERE c.code_digest = p_code FOR UPDATE OF c, g;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v.used_at IS NOT NULL THEN
    UPDATE public.mcp_grants SET revoked_at = coalesce(revoked_at, clock_timestamp()) WHERE grant_id = v.grant_id;
    RETURN NULL;
  END IF;
  IF v.expires_at <= clock_timestamp() OR v.revoked_at IS NOT NULL OR v.closed_at IS NOT NULL OR v.client_id <> p_client
     OR v.redirect_uri <> p_redirect OR v.code_challenge <> p_challenge OR v.resource <> p_resource THEN
    RETURN NULL;
  END IF;
  UPDATE public.mcp_codes SET used_at = clock_timestamp() WHERE code_digest = p_code;
  INSERT INTO public.mcp_tokens (token_digest, grant_id, kind, expires_at)
    VALUES (p_access, v.grant_id, 'access', clock_timestamp() + make_interval(secs => p_access_seconds));
  IF p_refresh IS NOT NULL THEN
    INSERT INTO public.mcp_tokens (token_digest, grant_id, kind, expires_at)
      VALUES (p_refresh, v.grant_id, 'refresh', clock_timestamp() + make_interval(secs => p_refresh_seconds));
  END IF;
  RETURN v.scope;
END;
$$;

-- A new access and refresh token for a refresh token, which is spent. One presented again ends the grant (RFC 9700 4.14.2).
CREATE FUNCTION mcp_refresh(
  p_refresh bytea, p_client text, p_resource text, p_access bytea, p_next bytea, p_access_seconds integer, p_refresh_seconds integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v record;
BEGIN
  SELECT t.grant_id, t.expires_at, t.used_at, g.client_id, g.resource, g.scope, g.revoked_at, a.closed_at
  INTO v FROM public.mcp_tokens t JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a USING (account_id)
  WHERE t.token_digest = p_refresh AND t.kind = 'refresh' FOR UPDATE OF t, g;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v.used_at IS NOT NULL THEN
    UPDATE public.mcp_grants SET revoked_at = coalesce(revoked_at, clock_timestamp()) WHERE grant_id = v.grant_id;
    RETURN NULL;
  END IF;
  IF v.expires_at <= clock_timestamp() OR v.revoked_at IS NOT NULL OR v.closed_at IS NOT NULL OR v.client_id <> p_client
     OR v.resource <> p_resource THEN
    RETURN NULL;
  END IF;
  UPDATE public.mcp_tokens SET used_at = clock_timestamp() WHERE token_digest = p_refresh;
  INSERT INTO public.mcp_tokens (token_digest, grant_id, kind, expires_at) VALUES
    (p_access, v.grant_id, 'access', clock_timestamp() + make_interval(secs => p_access_seconds)),
    (p_next, v.grant_id, 'refresh', clock_timestamp() + make_interval(secs => p_refresh_seconds));
  RETURN v.scope;
END;
$$;

-- What the MCP endpoint checks on every request: a live access token for this resource, of an open account.
CREATE FUNCTION mcp_token_account(p_access bytea, p_resource text)
RETURNS TABLE (account_id uuid, scope text, client_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT g.account_id, g.scope, g.client_id FROM public.mcp_tokens t
  JOIN public.mcp_grants g USING (grant_id) JOIN public.accounts a ON a.account_id = g.account_id
  WHERE t.token_digest = p_access AND t.kind = 'access' AND t.expires_at > clock_timestamp()
    AND g.revoked_at IS NULL AND g.resource = p_resource AND a.closed_at IS NULL
$$;

-- RFC 7009 from the client, or the participant in the game: the grant ends with every token of it.
CREATE FUNCTION mcp_revoke(p_token bytea, p_client text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  UPDATE public.mcp_grants g SET revoked_at = coalesce(g.revoked_at, clock_timestamp())
  FROM public.mcp_tokens t WHERE t.token_digest = p_token AND t.grant_id = g.grant_id AND g.client_id = p_client
$$;

CREATE FUNCTION mcp_disconnect(p_account uuid, p_grant uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH ended AS (
    UPDATE public.mcp_grants SET revoked_at = clock_timestamp()
    WHERE grant_id = p_grant AND account_id = p_account AND revoked_at IS NULL RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM ended)
$$;

REVOKE EXECUTE ON FUNCTION mcp_register_client(text,text,text[]), mcp_approve(uuid,text,text,text,text,text,bytea),
  mcp_exchange_code(bytea,text,text,text,text,bytea,bytea,integer,integer), mcp_refresh(bytea,text,text,bytea,bytea,integer,integer),
  mcp_token_account(bytea,text), mcp_revoke(bytea,text), mcp_disconnect(uuid,uuid) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (41);
