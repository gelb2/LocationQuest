-- 운영자 로그인을 아이디·비밀번호만으로 한다(사용자 지시 2026-12-06). 비밀번호가 없는 계정은 /admin/login에서 처음 넣은 비밀번호를 그 계정의
-- 비밀번호로 저장하고, 운영 MCP 연결 승인은 인증 앱 등록을 요구하지 않는다. 인증 앱 표·열·함수는 지우지 않고 웹이 쓰지 않는다.
-- 정본: OPERATOR-SECURITY-CANON.md#최고관리자-계정 · 이전 코드와 함께 돈다: 함수 하나를 더하고 mcp_approve의 조건 하나를 뺀다. 행은 바꾸지 않는다.

-- The first password of an operator account without one, typed at /admin/login. Only an account made without a password and not moved
-- by 055 (`admin` from ensure_admin_operator): a moved account keeps its roles for the registration tool and nobody signs in as it.
-- The update waits on the row lock, so of two first sign-ins at once only one sets it. Returns the account, or NULL when the account
-- already has a password, was moved, or does not exist. The account itself is the actor of the record.
CREATE FUNCTION claim_operator_password(p_username text, p_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_account uuid;
BEGIN
  IF p_hash IS NULL OR p_hash !~ '^s1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$' THEN RETURN NULL; END IF;
  UPDATE public.operator_accounts SET password_hash = p_hash, password_set_at = clock_timestamp(), login_attempts = 0
    WHERE username = lower(btrim(coalesce(p_username, ''))) AND password_hash IS NULL AND moved_from IS NULL
    RETURNING account_id INTO v_account;
  IF NOT FOUND THEN RETURN NULL; END IF;
  INSERT INTO public.operator_account_audit (actor_id, account_id, action, reason) VALUES (v_account, v_account, 'password', '첫 로그인');
  RETURN v_account;
END;
$$;

-- 055's approval of an AI app without the registered authenticator: the operator resource needs an operator account with an editorial role.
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

REVOKE EXECUTE ON FUNCTION claim_operator_password(text, text) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (57);
