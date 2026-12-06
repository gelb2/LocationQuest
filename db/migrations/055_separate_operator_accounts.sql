-- 운영자 계정을 참가자(익명) 계정과 떼어 별도 표·별도 로그인(/admin/login, 아이디·비밀번호·인증 앱)으로 옮기고, 최고관리자 `admin`을 미리 넣는다.
-- 정본: OPERATOR-SECURITY-CANON.md#최고관리자-계정 · 사용자 정책(2026-12-04·12-06): 참가자는 익명, 최고관리자는 로그인, 아이디 admin, CMS는 별도 관리자 사이트.
-- 이전 코드와 함께 돈다: 표와 함수를 더하고 이전 함수(change_operator_role, bootstrap_operator, enroll_operator_code 등)는 그대로 둔다.
-- 새 웹 코드는 부르지 않는다. 이전 웹 코드는 참가자 계정의 권한을 읽으므로 권한을 옮긴 뒤에는 운영 화면이 닫힐 뿐 오류는 없다.
-- 최고관리자 `admin`은 이 파일이 넣지 않는다. scripts/apply-migrations.mjs --apply가 마이그레이션과 실행 권한 뒤에 ensure_admin_operator()를
-- 부른다(여러 번 불러도 같다). 이 파일을 적용한 직후의 빈 DB에는 최고관리자가 없다.
-- 계정 ID는 accounts에 둔다. 운영 기록의 담당자 열(actor_id, reviewed_by 등)이 accounts를 가리키기 때문이다. 운영자 계정에는 참가자 신원
-- (participant_web_identities)이 없어 참가자 세션·참가·순위에 들어가지 않는다.

CREATE TABLE operator_accounts (
  account_id uuid PRIMARY KEY REFERENCES accounts,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z][a-z0-9_.-]{2,31}$'),
  -- scrypt(N=32768, r=8, p=2) 's1.<salt>.<key>', the participant password format. NULL until the owner's command or the CMS sets one.
  password_hash text CHECK (password_hash ~ '^s1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$'),
  password_set_at timestamptz,
  login_attempts integer NOT NULL DEFAULT 0,
  login_window timestamptz NOT NULL DEFAULT clock_timestamp(),
  totp_sealed text,
  totp_step bigint NOT NULL DEFAULT 0,
  totp_attempts integer NOT NULL DEFAULT 0,
  totp_window timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_by uuid REFERENCES accounts,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  -- The participant account whose roles moved here by this migration.
  moved_from uuid UNIQUE REFERENCES accounts,
  has_password boolean GENERATED ALWAYS AS (password_hash IS NOT NULL) STORED,
  enrolled boolean GENERATED ALWAYS AS (totp_sealed IS NOT NULL) STORED,
  CHECK ((password_hash IS NULL) = (password_set_at IS NULL))
);

-- The browser keeps a random token in __Host-lq-admin; this keeps its SHA-256. verified_at is the last authenticator code (30 minutes).
CREATE TABLE operator_sessions (
  token_digest bytea PRIMARY KEY CHECK (octet_length(token_digest) = 32),
  account_id uuid NOT NULL REFERENCES operator_accounts ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  verified_at timestamptz
);
CREATE INDEX operator_sessions_by_account ON operator_sessions (account_id);
CREATE INDEX operator_sessions_by_expiry ON operator_sessions (expires_at);

-- Accounts made, passwords set and roles moved. actor_id is NULL for the database owner (this migration or the password command).
CREATE TABLE operator_account_audit (
  audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES accounts,
  account_id uuid NOT NULL REFERENCES operator_accounts,
  action text NOT NULL CHECK (action IN ('created', 'password', 'moved')),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 300),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX operator_account_audit_by_account ON operator_account_audit (account_id, audit_id DESC);
CREATE INDEX operator_account_audit_by_time ON operator_account_audit (occurred_at DESC);

-- A removed authenticator no longer comes with an enrollment code: the operator registers a new one at the next sign-in.
ALTER TABLE operator_enrollment_audit ALTER COLUMN expires_at DROP NOT NULL;

-- The name the operator screens show for an account: the operator's username, or a participant's nickname for older records.
CREATE FUNCTION account_name(p_account uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT coalesce((SELECT username FROM public.operator_accounts WHERE account_id = p_account),
                  (SELECT nickname FROM public.account_credentials WHERE account_id = p_account))
$$;

-- Each try counts before the password is compared: ten in five minutes for one username, like the participant nickname.
-- limited is true when the username exists and has no tries left; the caller compares nothing then.
CREATE FUNCTION begin_operator_login(p_username text)
RETURNS TABLE (account_id uuid, password_hash text, limited boolean) LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  WITH counted AS (
    UPDATE public.operator_accounts o SET
      login_attempts = CASE WHEN o.login_window < clock_timestamp() - interval '5 minutes' THEN 1 ELSE o.login_attempts + 1 END,
      login_window = CASE WHEN o.login_window < clock_timestamp() - interval '5 minutes' THEN clock_timestamp() ELSE o.login_window END
    WHERE o.username = lower(p_username)
      AND (o.login_attempts < 10 OR o.login_window < clock_timestamp() - interval '5 minutes')
    RETURNING o.account_id, o.password_hash
  )
  SELECT account_id, password_hash, false FROM counted
  UNION ALL
  SELECT o.account_id, NULL, true FROM public.operator_accounts o
  WHERE o.username = lower(p_username) AND NOT EXISTS (SELECT 1 FROM counted)
$$;

-- The password matched p_hash: the tries start again and a session opens without the authenticator step done.
CREATE FUNCTION open_operator_session(p_account uuid, p_hash text, p_digest bytea, p_seconds integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF p_digest IS NULL OR octet_length(p_digest) <> 32 OR p_seconds IS NULL OR p_seconds NOT BETWEEN 60 AND 43200 THEN RETURN false; END IF;
  UPDATE public.operator_accounts SET login_attempts = 0 WHERE account_id = p_account AND password_hash = p_hash;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM public.operator_sessions WHERE account_id = p_account AND expires_at <= statement_timestamp();
  INSERT INTO public.operator_sessions (token_digest, account_id, expires_at)
    VALUES (p_digest, p_account, statement_timestamp() + make_interval(secs => p_seconds));
  RETURN true;
END;
$$;

CREATE FUNCTION read_operator_session(p_digest bytea)
RETURNS TABLE (account_id uuid, username text, verified boolean, enrolled boolean) LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT s.account_id, o.username, coalesce(s.verified_at > statement_timestamp() - interval '30 minutes', false), o.totp_sealed IS NOT NULL
  FROM public.operator_sessions s JOIN public.operator_accounts o USING (account_id)
  WHERE s.token_digest = p_digest AND s.expires_at > statement_timestamp()
$$;

CREATE FUNCTION close_operator_session(p_digest bytea) RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  DELETE FROM public.operator_sessions WHERE token_digest = p_digest
$$;

-- Five authenticator tries in five minutes for one account, counted before any code is compared.
CREATE FUNCTION begin_operator_totp(p_account uuid) RETURNS TABLE (sealed text) LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  UPDATE public.operator_accounts SET
    totp_attempts = CASE WHEN totp_window < clock_timestamp() - interval '5 minutes' THEN 1 ELSE totp_attempts + 1 END,
    totp_window = CASE WHEN totp_window < clock_timestamp() - interval '5 minutes' THEN clock_timestamp() ELSE totp_window END
  WHERE account_id = p_account AND (totp_attempts < 5 OR totp_window < clock_timestamp() - interval '5 minutes')
  RETURNING totp_sealed
$$;

-- The first authenticator of an account that holds a role. The web calls it only from a session the password opened.
CREATE FUNCTION enroll_operator_totp(p_account uuid, p_sealed text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_enrolled boolean;
BEGIN
  SELECT totp_sealed IS NOT NULL INTO v_enrolled FROM public.operator_accounts WHERE account_id = p_account FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_account) THEN RETURN 'forbidden'; END IF;
  IF v_enrolled THEN RETURN 'enrolled'; END IF;
  IF p_sealed IS NULL OR p_sealed = '' THEN RETURN 'invalid'; END IF;
  UPDATE public.operator_accounts SET totp_sealed = p_sealed, totp_step = 0 WHERE account_id = p_account;
  RETURN 'saved';
END;
$$;

-- A code from a time step after the last one used marks this session verified for 30 minutes.
CREATE FUNCTION finish_operator_totp(p_account uuid, p_digest bytea, p_step bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  UPDATE public.operator_accounts SET totp_step = p_step, totp_attempts = 0
  WHERE account_id = p_account AND totp_sealed IS NOT NULL AND totp_step < p_step;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.operator_sessions SET verified_at = clock_timestamp()
  WHERE token_digest = p_digest AND account_id = p_account AND expires_at > clock_timestamp();
  RETURN FOUND;
END;
$$;

-- A super administrator makes an operator account with its roles in one transaction. The first password is the operator's own,
-- typed on the same screen; the owner's password command can replace it later.
CREATE FUNCTION create_operator_account(p_actor uuid, p_username text, p_roles text[], p_hash text, p_reason text)
RETURNS TABLE (outcome text, account_id uuid) LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_name text := lower(btrim(coalesce(p_username, '')));
  v_account uuid;
  v_role text;
  v_version integer := 1;
BEGIN
  IF v_name !~ '^[a-z][a-z0-9_.-]{2,31}$' OR p_roles IS NULL OR cardinality(p_roles) = 0
     OR EXISTS (SELECT 1 FROM unnest(p_roles) r WHERE r IS NULL OR r NOT IN ('place_admin', 'quest_reviewer', 'quest_editor', 'quest_publisher', 'super_admin'))
     OR p_hash IS NULL OR p_hash !~ '^s1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$'
     OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(710113631);
  IF NOT EXISTS (SELECT 1 FROM public.account_roles r WHERE r.account_id = p_actor AND r.role = 'super_admin') THEN
    RETURN QUERY SELECT 'forbidden'::text, NULL::uuid; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.operator_accounts o WHERE o.username = v_name) THEN
    RETURN QUERY SELECT 'taken'::text, NULL::uuid; RETURN;
  END IF;
  INSERT INTO public.accounts DEFAULT VALUES RETURNING accounts.account_id INTO v_account;
  INSERT INTO public.operator_accounts (account_id, username, password_hash, password_set_at, created_by)
    VALUES (v_account, v_name, p_hash, clock_timestamp(), p_actor);
  FOR v_role IN SELECT DISTINCT r FROM unnest(p_roles) r ORDER BY 1 LOOP
    v_version := v_version + 1;
    INSERT INTO public.account_roles (account_id, role) VALUES (v_account, v_role);
    INSERT INTO public.operator_role_audit (actor_id, account_id, role, granted, role_version, reason)
      VALUES (p_actor, v_account, v_role, true, v_version, btrim(p_reason));
  END LOOP;
  UPDATE public.accounts SET operator_role_version = v_version WHERE accounts.account_id = v_account;
  INSERT INTO public.operator_account_audit (actor_id, account_id, action, reason) VALUES (p_actor, v_account, 'created', btrim(p_reason));
  RETURN QUERY SELECT 'created'::text, v_account;
END;
$$;

-- Run by the database owner from scripts/set-operator-password.mjs only. Sets or replaces the password, closes the account's sessions
-- and records it. Returns the number of sessions closed.
CREATE FUNCTION set_operator_password(p_username text, p_hash text, p_reason text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_account uuid;
  v_closed integer;
BEGIN
  IF p_hash IS NULL OR p_hash !~ '^s1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$' THEN RAISE EXCEPTION 'The password hash is not in the s1 format'; END IF;
  IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'A reason is required'; END IF;
  UPDATE public.operator_accounts SET password_hash = p_hash, password_set_at = clock_timestamp(), login_attempts = 0
    WHERE username = lower(btrim(coalesce(p_username, ''))) RETURNING account_id INTO v_account;
  IF NOT FOUND THEN RAISE EXCEPTION 'No operator account has that username'; END IF;
  DELETE FROM public.operator_sessions WHERE account_id = v_account;
  GET DIAGNOSTICS v_closed = ROW_COUNT;
  INSERT INTO public.operator_account_audit (account_id, action, reason) VALUES (v_account, 'password', btrim(p_reason));
  RETURN v_closed;
END;
$$;

-- A role goes only to an operator account. Revoking still works on a participant account that kept one from before.
-- 015's change_operator_role stays as it was for the earlier code; the web calls this one.
CREATE FUNCTION change_operator_account_role(
  p_actor uuid, p_target uuid, p_role text, p_grant boolean, p_version integer, p_reason text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_version integer;
BEGIN
  IF p_role IS NULL OR p_role NOT IN ('place_admin', 'quest_reviewer', 'quest_editor', 'quest_publisher', 'super_admin')
     OR p_grant IS NULL OR p_version IS NULL OR p_version < 1
     OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN
    RETURN 'invalid';
  END IF;

  PERFORM pg_advisory_xact_lock(710113631);
  IF NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin') THEN
    RETURN 'forbidden';
  END IF;
  SELECT operator_role_version INTO v_version FROM public.accounts WHERE account_id = p_target FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF p_grant AND NOT EXISTS (SELECT 1 FROM public.operator_accounts WHERE account_id = p_target) THEN RETURN 'not_operator'; END IF;
  IF v_version <> p_version THEN RETURN 'conflict'; END IF;
  IF p_grant = EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_target AND role = p_role) THEN
    RETURN 'unchanged';
  END IF;
  IF NOT p_grant AND p_role = 'super_admin' AND NOT EXISTS (
    SELECT 1 FROM public.account_roles WHERE role = 'super_admin' AND account_id <> p_target
  ) THEN
    RETURN 'last_super_admin';
  END IF;

  IF p_grant THEN
    INSERT INTO public.account_roles (account_id, role) VALUES (p_target, p_role);
  ELSE
    DELETE FROM public.account_roles WHERE account_id = p_target AND role = p_role;
  END IF;
  UPDATE public.accounts SET operator_role_version = v_version + 1 WHERE account_id = p_target;
  INSERT INTO public.operator_role_audit (actor_id, account_id, role, granted, role_version, reason)
    VALUES (p_actor, p_target, p_role, p_grant, v_version + 1, btrim(p_reason));
  RETURN 'changed';
END;
$$;

-- A super administrator removes another operator's authenticator with a reason. Their sessions close; at the next sign-in, after the
-- password, they register a new one.
CREATE FUNCTION reset_operator_totp(p_actor uuid, p_target uuid, p_version integer, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_version integer;
  v_enrolled boolean;
BEGIN
  IF p_version IS NULL OR p_version < 1 OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN
    RETURN 'invalid';
  END IF;
  PERFORM pg_advisory_xact_lock(710113631);
  IF NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin') THEN RETURN 'forbidden'; END IF;
  IF p_actor = p_target THEN RETURN 'self'; END IF;
  SELECT operator_role_version INTO v_version FROM public.accounts WHERE account_id = p_target FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_version <> p_version THEN RETURN 'conflict'; END IF;
  SELECT totp_sealed IS NOT NULL INTO v_enrolled FROM public.operator_accounts WHERE account_id = p_target FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_operator'; END IF;
  IF NOT v_enrolled THEN RETURN 'not_enrolled'; END IF;
  UPDATE public.accounts SET operator_role_version = v_version + 1 WHERE account_id = p_target;
  UPDATE public.operator_accounts SET totp_sealed = NULL, totp_step = 0 WHERE account_id = p_target;
  DELETE FROM public.operator_sessions WHERE account_id = p_target;
  INSERT INTO public.operator_enrollment_audit (actor_id, account_id, removed, role_version, reason, expires_at)
    VALUES (p_actor, p_target, true, v_version + 1, btrim(p_reason), NULL);
  RETURN 'reset';
END;
$$;

-- Failed sign-ins are kept for operator accounts, with or without a role, and for participant accounts that still hold one.
CREATE OR REPLACE FUNCTION record_operator_auth_failure(p_account uuid, p_kind text, p_network bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH old AS (DELETE FROM public.operator_auth_failures WHERE occurred_at < statement_timestamp() - interval '1 year')
  INSERT INTO public.operator_auth_failures (account_id, kind, network)
  SELECT p_account, p_kind, p_network WHERE EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_account)
    OR EXISTS (SELECT 1 FROM public.operator_accounts WHERE account_id = p_account)
$$;

-- An operator account is not a participant: registering one in a program answers as for an unknown account.
CREATE OR REPLACE FUNCTION register_quest_participant(p_actor uuid, p_program uuid, p_account uuid)
RETURNS TABLE (outcome text, id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::uuid; RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.operator_accounts WHERE account_id = p_account) THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid; RETURN;
  END IF;

  INSERT INTO public.program_participations (program_id, account_id, registered_by, registered_at)
  SELECT program.program_id, target.account_id, p_actor, clock_timestamp()
  FROM public.programs program CROSS JOIN public.accounts target
  WHERE program.program_id = p_program AND target.account_id = p_account
  ON CONFLICT (program_id, account_id) DO NOTHING RETURNING participation_id INTO v_id;
  IF FOUND THEN RETURN QUERY SELECT 'created'::text, v_id; RETURN; END IF;

  SELECT participation_id INTO v_id FROM public.program_participations WHERE program_id = p_program AND account_id = p_account;
  IF FOUND THEN RETURN QUERY SELECT 'existing'::text, v_id; RETURN; END IF;
  RETURN QUERY SELECT 'not_found'::text, NULL::uuid;
END;
$$;

-- 032's hourly clean-up, and expired operator sessions with it.
CREATE OR REPLACE FUNCTION remove_expired_sessions(p_limit integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  DELETE FROM public.request_counts WHERE ends_at <= clock_timestamp();
  DELETE FROM public.screen_failures WHERE day < (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date - 30;
  UPDATE public.capture_sessions session SET distance_m = NULL, accuracy_m = NULL
  WHERE distance_m IS NOT NULL AND located_at < statement_timestamp() - interval '30 days'
    AND NOT EXISTS (SELECT 1 FROM public.quest_submissions photo
      WHERE photo.capture_session_id = session.capture_session_id AND photo.status = 'pending');
  UPDATE public.capture_sessions SET located_at = NULL
  WHERE distance_m IS NULL AND located_at < statement_timestamp() - interval '6 months';
  DELETE FROM public.operator_access WHERE opened_at < statement_timestamp() - interval '1 year';
  DELETE FROM public.operator_sessions WHERE token_digest IN (
    SELECT token_digest FROM public.operator_sessions WHERE expires_at <= statement_timestamp() LIMIT least(greatest(p_limit, 0), 1000));
  WITH removed AS (
    DELETE FROM public.participant_web_sessions WHERE token_digest IN (
      SELECT token_digest FROM public.participant_web_sessions WHERE expires_at <= statement_timestamp()
      LIMIT least(greatest(p_limit, 0), 1000))
    RETURNING 1
  ) SELECT count(*)::integer FROM removed
$$;

-- 051's approval of an AI app: the operator resource needs an operator account with an editorial role and a registered authenticator.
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
    WHERE r.account_id = p_account AND r.role IN ('quest_editor', 'quest_publisher') AND o.enrolled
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

-- 054's audit list with the operator's username for each account, and the account events (made, password set, roles moved).
CREATE OR REPLACE FUNCTION list_operator_audit(
  p_actor uuid, p_kind text, p_who uuid, p_target text, p_from timestamptz, p_until timestamptz,
  p_before_at timestamptz, p_before_key text, p_limit integer
) RETURNS TABLE (occurred_at timestamptz, row_key text, kind text, actor_id uuid, actor_name text, subject text,
  target_id text, detail text, flag boolean, reason text, network text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_from timestamptz := coalesce(p_from, '-infinity');
  v_until timestamptz := coalesce(p_until, 'infinity');
  v_at timestamptz := coalesce(p_before_at, 'infinity');
  v_key text := coalesce(p_before_key, '');
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 201);
  v_like text := '%' || replace(replace(replace(coalesce(p_target, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin') THEN RETURN; END IF;
  RETURN QUERY
  WITH events AS (
    (SELECT a.occurred_at AS at, 'role:' || a.audit_id AS key, 'role'::text AS kind, a.actor_id AS actor,
       coalesce(public.account_name(a.account_id), a.account_id::text) AS subject, a.account_id::text AS target, a.role AS detail, a.granted AS flag,
       a.reason, NULL::text AS network
     FROM public.operator_role_audit a
     WHERE p_kind IN ('all', 'role') AND (p_who IS NULL OR p_who IN (a.actor_id, a.account_id))
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND coalesce(public.account_name(a.account_id), a.account_id::text) ILIKE v_like
       AND (a.occurred_at, 'role:' || a.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT a.occurred_at, 'enrollment:' || a.audit_id, 'enrollment', a.actor_id, coalesce(public.account_name(a.account_id), a.account_id::text),
       a.account_id::text, NULL, a.removed, a.reason, NULL
     FROM public.operator_enrollment_audit a
     WHERE p_kind IN ('all', 'enrollment') AND (p_who IS NULL OR p_who IN (a.actor_id, a.account_id))
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND coalesce(public.account_name(a.account_id), a.account_id::text) ILIKE v_like
       AND (a.occurred_at, 'enrollment:' || a.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT a.occurred_at, 'account:' || a.audit_id, 'account', a.actor_id, o.username, a.account_id::text, a.action, NULL, a.reason, NULL
     FROM public.operator_account_audit a JOIN public.operator_accounts o USING (account_id)
     WHERE p_kind IN ('all', 'account') AND (p_who IS NULL OR p_who IN (a.actor_id, a.account_id))
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND o.username ILIKE v_like
       AND (a.occurred_at, 'account:' || a.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT a.changed_at, 'place:' || a.audit_id, 'place', a.actor_id, coalesce(v.name, a.place_id::text), a.place_id::text,
       NULL, a.paused, a.reason, NULL
     FROM public.place_availability_audit a JOIN public.places p USING (place_id)
     LEFT JOIN public.place_versions v ON v.place_version_id = p.current_public_version_id
     WHERE p_kind IN ('all', 'place') AND (p_who IS NULL OR a.actor_id = p_who)
       AND a.changed_at >= v_from AND a.changed_at < v_until AND coalesce(v.name, a.place_id::text) ILIKE v_like
       AND (a.changed_at, 'place:' || a.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT a.occurred_at, 'course:' || a.run_id || ':' || a.distribution_version, 'course', a.actor_id,
       coalesce(d.title, g.name), d.draft_id::text, NULL, a.paused, a.reason, NULL
     FROM public.course_availability_audit a JOIN public.course_runs r USING (run_id) JOIN public.programs g USING (program_id)
     LEFT JOIN public.quest_course_drafts d ON d.published_run_id = a.run_id
     WHERE p_kind IN ('all', 'course') AND (p_who IS NULL OR a.actor_id = p_who)
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND coalesce(d.title, g.name) ILIKE v_like
       AND (a.occurred_at, 'course:' || a.run_id || ':' || a.distribution_version) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT d.updated_at, d.state || ':' || d.draft_id, CASE d.state WHEN 'published' THEN 'publish' ELSE 'archive' END, d.updated_by,
       d.title, d.draft_id::text, NULL, NULL, NULL, NULL
     FROM public.quest_course_drafts d
     WHERE d.state IN ('published', 'archived') AND p_kind IN ('all', CASE d.state WHEN 'published' THEN 'publish' ELSE 'archive' END)
       AND (p_who IS NULL OR d.updated_by = p_who) AND d.updated_at >= v_from AND d.updated_at < v_until AND d.title ILIKE v_like
       AND (d.updated_at, d.state || ':' || d.draft_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT q.reviewed_at, 'photo:' || q.review_id, 'photo', q.reviewer_id, v.name, q.submission_id::text, q.decision, NULL, q.reason, NULL
     FROM public.quest_reviews q JOIN public.quest_issues i USING (issue_id) JOIN public.quest_definitions f USING (definition_id)
     JOIN public.place_versions v ON v.place_version_id = f.place_version_id
     WHERE p_kind IN ('all', 'photo') AND q.reviewer_id <> '00000000-0000-4000-8000-000000000015'
       AND (p_who IS NULL OR q.reviewer_id = p_who) AND q.reviewed_at >= v_from AND q.reviewed_at < v_until AND v.name ILIKE v_like
       AND (q.reviewed_at, 'photo:' || q.review_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT s.reviewed_at, 'report:' || s.submission_id, 'report', s.reviewed_by,
       coalesce(s.proposal #>> '{details,name}', v.name, '장소 제보'), s.submission_id::text, s.state, NULL, s.reason, NULL
     FROM public.place_submissions s LEFT JOIN public.places p ON p.place_id = s.place_id
     LEFT JOIN public.place_versions v ON v.place_version_id = p.current_public_version_id
     WHERE p_kind IN ('all', 'report') AND s.reviewed_at IS NOT NULL AND s.request_key NOT LIKE 'source.%'
       AND (p_who IS NULL OR s.reviewed_by = p_who) AND s.reviewed_at >= v_from AND s.reviewed_at < v_until
       AND coalesce(s.proposal #>> '{details,name}', v.name, '장소 제보') ILIKE v_like
       AND (s.reviewed_at, 'report:' || s.submission_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT c.decided_at, 'candidate:' || c.candidate_id, 'candidate', c.decided_by, c.name, c.candidate_id::text, c.state, NULL, c.reason, NULL
     FROM public.place_candidates c
     WHERE p_kind IN ('all', 'candidate') AND c.decided_at IS NOT NULL
       AND (p_who IS NULL OR c.decided_by = p_who) AND c.decided_at >= v_from AND c.decided_at < v_until AND c.name ILIKE v_like
       AND (c.decided_at, 'candidate:' || c.candidate_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT c.checked_at, 'feature:' || c.check_id, 'feature', c.checked_by, coalesce(v.name, f.place_id::text) || ' · ' || f.value,
       f.place_id::text, c.outcome || ' ' || encode(c.photo_sha256, 'hex'), NULL, coalesce(c.seen || ' · ' || c.note, c.note), NULL
     FROM public.place_feature_checks c JOIN public.place_features f USING (feature_id) JOIN public.places p ON p.place_id = f.place_id
     LEFT JOIN public.place_versions v ON v.place_version_id = p.current_public_version_id
     WHERE p_kind IN ('all', 'feature') AND (p_who IS NULL OR c.checked_by = p_who)
       AND c.checked_at >= v_from AND c.checked_at < v_until AND coalesce(v.name, f.place_id::text) || ' · ' || f.value ILIKE v_like
       AND (c.checked_at, 'feature:' || c.check_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT r.decided_at, 'recheck:' || r.recheck_id, 'feature', r.decided_by, coalesce(v.name, f.place_id::text) || ' · ' || f.value,
       f.place_id::text, 'recheck ' || r.previous_status, NULL, r.change || ' · ' || r.reason, NULL
     FROM public.place_feature_rechecks r JOIN public.place_features f USING (feature_id) JOIN public.places p ON p.place_id = f.place_id
     LEFT JOIN public.place_versions v ON v.place_version_id = p.current_public_version_id
     WHERE p_kind IN ('all', 'feature') AND (p_who IS NULL OR r.decided_by = p_who)
       AND r.decided_at >= v_from AND r.decided_at < v_until AND coalesce(v.name, f.place_id::text) || ' · ' || f.value ILIKE v_like
       AND (r.decided_at, 'recheck:' || r.recheck_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT o.opened_at, 'access:' || o.access_id, 'access', o.account_id, o.page, NULL, NULL, NULL, NULL, o.network
     FROM public.operator_access o
     WHERE p_kind IN ('all', 'access') AND (p_who IS NULL OR o.account_id = p_who)
       AND o.opened_at >= greatest(v_from, statement_timestamp() - interval '1 year') AND o.opened_at < v_until AND o.page ILIKE v_like
       AND (o.opened_at, 'access:' || o.access_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT x.occurred_at, 'failure:' || x.failure_id, 'failure', x.account_id, coalesce(public.account_name(x.account_id), x.account_id::text),
       x.account_id::text, x.kind, NULL, NULL, encode(substring(x.network FROM 1 FOR 4), 'hex')
     FROM public.operator_auth_failures x
     WHERE p_kind IN ('all', 'failure') AND (p_who IS NULL OR x.account_id = p_who)
       AND x.occurred_at >= v_from AND x.occurred_at < v_until AND coalesce(public.account_name(x.account_id), x.account_id::text) ILIKE v_like
       AND (x.occurred_at, 'failure:' || x.failure_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
  )
  SELECT e.at, e.key, e.kind, e.actor, public.account_name(e.actor), e.subject, e.target, e.detail, e.flag, e.reason, e.network
  FROM events e
  ORDER BY e.at DESC, e.key DESC LIMIT v_limit;
END;
$$;

-- Roles held by participant accounts move to new operator accounts: the username is the nickname when it fits the username rule and
-- is free, otherwise op-<first 8 hex of the old ID>. The password hash moves with it, so the person signs in at /admin/login with the
-- same password. The authenticator does not: its secret is sealed to the old account ID, so it is registered again at that sign-in.
-- Both accounts get the role changes in operator_role_audit (database owner, reason below). The participant account keeps its play.
DO $$
DECLARE
  v_old uuid;
  v_new uuid;
  v_name text;
  v_hash text;
  v_version integer;
  v_role text;
BEGIN
  PERFORM pg_advisory_xact_lock(710113631);
  FOR v_old IN SELECT DISTINCT r.account_id FROM account_roles r
    WHERE NOT EXISTS (SELECT 1 FROM operator_accounts o WHERE o.account_id = r.account_id) ORDER BY 1 LOOP
    v_name := NULL;
    v_hash := NULL;
    SELECT lower(c.nickname), c.password_hash INTO v_name, v_hash FROM account_credentials c WHERE c.account_id = v_old;
    IF v_name IS NULL OR v_name !~ '^[a-z][a-z0-9_.-]{2,31}$' OR v_name = 'admin'
       OR EXISTS (SELECT 1 FROM operator_accounts WHERE username = v_name) THEN
      v_name := 'op-' || left(replace(v_old::text, '-', ''), 8);
    END IF;
    IF v_hash IS NOT NULL AND v_hash !~ '^s1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$' THEN v_hash := NULL; END IF;
    INSERT INTO accounts DEFAULT VALUES RETURNING account_id INTO v_new;
    INSERT INTO operator_accounts (account_id, username, password_hash, password_set_at, moved_from)
      VALUES (v_new, v_name, v_hash, CASE WHEN v_hash IS NOT NULL THEN clock_timestamp() END, v_old);
    v_version := 1;
    FOR v_role IN SELECT role FROM account_roles WHERE account_id = v_old ORDER BY role LOOP
      v_version := v_version + 1;
      INSERT INTO account_roles (account_id, role) VALUES (v_new, v_role);
      INSERT INTO operator_role_audit (account_id, role, granted, role_version, reason)
        VALUES (v_new, v_role, true, v_version, '운영자 계정 분리: 참가자 계정의 권한을 옮김');
    END LOOP;
    UPDATE accounts SET operator_role_version = v_version WHERE account_id = v_new;
    SELECT operator_role_version INTO v_version FROM accounts WHERE account_id = v_old FOR UPDATE;
    FOR v_role IN SELECT role FROM account_roles WHERE account_id = v_old ORDER BY role LOOP
      v_version := v_version + 1;
      INSERT INTO operator_role_audit (account_id, role, granted, role_version, reason)
        VALUES (v_old, v_role, false, v_version, '운영자 계정 분리: 운영자 계정 ' || v_name || '(으)로 옮김');
    END LOOP;
    DELETE FROM account_roles WHERE account_id = v_old;
    UPDATE accounts SET operator_role_version = v_version WHERE account_id = v_old;
    UPDATE participant_web_sessions SET operator_acr = NULL, operator_authenticated_at = NULL WHERE account_id = v_old;
    INSERT INTO operator_account_audit (account_id, action, reason) VALUES (v_new, 'moved', '참가자 계정의 운영 권한을 옮김');
  END LOOP;
END $$;

-- The super administrator `admin`, without a password: the user sets it on their own Mac with scripts/set-operator-password.mjs.
-- Called by scripts/apply-migrations.mjs --apply after the migrations and the grants, by the database owner only. Calling it again changes
-- nothing. Returns 'created', 'granted' (the account was there without the role) or 'exists'.
CREATE FUNCTION ensure_admin_operator() RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_admin uuid;
  v_version integer;
  v_outcome text := 'exists';
BEGIN
  PERFORM pg_advisory_xact_lock(710113631);
  SELECT account_id INTO v_admin FROM public.operator_accounts WHERE username = 'admin';
  IF NOT FOUND THEN
    INSERT INTO public.accounts DEFAULT VALUES RETURNING account_id INTO v_admin;
    INSERT INTO public.operator_accounts (account_id, username) VALUES (v_admin, 'admin');
    INSERT INTO public.operator_account_audit (account_id, action, reason) VALUES (v_admin, 'created', '최고관리자 admin 백필');
    v_outcome := 'created';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = v_admin AND role = 'super_admin') THEN
    INSERT INTO public.account_roles (account_id, role) VALUES (v_admin, 'super_admin');
    UPDATE public.accounts SET operator_role_version = operator_role_version + 1 WHERE account_id = v_admin
      RETURNING operator_role_version INTO v_version;
    INSERT INTO public.operator_role_audit (account_id, role, granted, role_version, reason)
      VALUES (v_admin, 'super_admin', true, v_version, '최고관리자 admin 백필');
    IF v_outcome = 'exists' THEN v_outcome := 'granted'; END IF;
  END IF;
  RETURN v_outcome;
END;
$$;

REVOKE EXECUTE ON FUNCTION account_name(uuid), begin_operator_login(text), open_operator_session(uuid, text, bytea, integer),
  read_operator_session(bytea), close_operator_session(bytea), begin_operator_totp(uuid), enroll_operator_totp(uuid, text),
  finish_operator_totp(uuid, bytea, bigint), create_operator_account(uuid, text, text[], text, text),
  set_operator_password(text, text, text), reset_operator_totp(uuid, uuid, integer, text),
  change_operator_account_role(uuid, uuid, text, boolean, integer, text), ensure_admin_operator() FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (55);
