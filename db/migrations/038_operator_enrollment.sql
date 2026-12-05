-- 첫 인증 앱 등록에 최고관리자가 준 1회용 등록 코드를 요구하고, 최고관리자가 다른 운영자의 인증 앱 등록을 해제하게 한다.
-- 열 두 개와 표 하나, 함수를 더한다. 기존 행은 바꾸지 않는다. 정본: OPERATOR-SECURITY-CANON.md#최고관리자-계정

ALTER TABLE account_credentials
  ADD COLUMN enroll_digest bytea CHECK (octet_length(enroll_digest) = 32),
  ADD COLUMN enroll_expires_at timestamptz,
  ADD CONSTRAINT account_credentials_enroll_pair CHECK ((enroll_digest IS NULL) = (enroll_expires_at IS NULL));

-- Who issued an enrollment code, and whether an enrolled authenticator was removed with it. actor_id is NULL for the database owner.
CREATE TABLE operator_enrollment_audit (
  audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES accounts,
  account_id uuid NOT NULL REFERENCES accounts,
  removed boolean NOT NULL,
  role_version integer NOT NULL,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 300),
  expires_at timestamptz NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX operator_enrollment_audit_by_account ON operator_enrollment_audit (account_id, audit_id DESC);

-- Stores the code's SHA-256 for 24 hours, removes the authenticator, closes the sessions it verified and records it.
-- The callers hold the role lock and have already moved the account's role version to p_version.
CREATE FUNCTION put_operator_enrollment(p_actor uuid, p_target uuid, p_version integer, p_reason text, p_digest bytea)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_removed boolean;
  v_expires timestamptz := clock_timestamp() + interval '24 hours';
BEGIN
  SELECT totp_sealed IS NOT NULL INTO v_removed FROM public.account_credentials WHERE account_id = p_target FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'The account has no nickname'; END IF;
  UPDATE public.account_credentials SET totp_sealed = NULL, totp_step = 0, enroll_digest = p_digest, enroll_expires_at = v_expires
  WHERE account_id = p_target;
  IF v_removed THEN
    UPDATE public.participant_web_sessions SET operator_acr = NULL, operator_authenticated_at = NULL
    WHERE account_id = p_target AND operator_acr = 'totp';
  END IF;
  INSERT INTO public.operator_enrollment_audit (actor_id, account_id, removed, role_version, reason, expires_at)
    VALUES (p_actor, p_target, v_removed, p_version, p_reason, v_expires);
  RETURN v_removed;
END;
$$;

-- A role given to a nickname account without an authenticator comes with a new enrollment code in the same transaction.
CREATE FUNCTION change_operator_role(
  p_actor uuid, p_target uuid, p_role text, p_grant boolean, p_version integer, p_reason text, p_digest bytea
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_outcome text := public.change_operator_role(p_actor, p_target, p_role, p_grant, p_version, p_reason);
BEGIN
  IF v_outcome <> 'changed' OR NOT p_grant OR p_digest IS NULL OR octet_length(p_digest) <> 32 OR NOT EXISTS (
    SELECT 1 FROM public.account_credentials WHERE account_id = p_target AND totp_sealed IS NULL
  ) THEN
    RETURN v_outcome;
  END IF;
  PERFORM public.put_operator_enrollment(p_actor, p_target, p_version + 1, btrim(p_reason), p_digest);
  RETURN 'issued';
END;
$$;

-- A super administrator removes another operator's authenticator, or issues a new code to one who has not enrolled yet.
CREATE FUNCTION issue_operator_enrollment(p_actor uuid, p_target uuid, p_version integer, p_reason text, p_digest bytea)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_version integer;
BEGIN
  IF p_version IS NULL OR p_version < 1 OR p_digest IS NULL OR octet_length(p_digest) <> 32
     OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN
    RETURN 'invalid';
  END IF;
  PERFORM pg_advisory_xact_lock(710113631);
  IF NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin') THEN
    RETURN 'forbidden';
  END IF;
  IF p_actor = p_target THEN RETURN 'self'; END IF;
  SELECT operator_role_version INTO v_version FROM public.accounts WHERE account_id = p_target FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_version <> p_version THEN RETURN 'conflict'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.account_credentials WHERE account_id = p_target) THEN RETURN 'no_nickname'; END IF;
  UPDATE public.accounts SET operator_role_version = v_version + 1 WHERE account_id = p_target;
  RETURN CASE WHEN public.put_operator_enrollment(p_actor, p_target, v_version + 1, btrim(p_reason), p_digest) THEN 'reset' ELSE 'issued' END;
END;
$$;

-- Run by the database owner when no other super administrator can issue the code: for the first one after
-- grant_first_super_admin, or for the only one who lost the app. Returns the code once; only its SHA-256 is kept.
CREATE FUNCTION issue_operator_enrollment_by_owner(p_nickname text, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_account uuid;
  v_version integer;
  v_random bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  v_code text := '';
BEGIN
  IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'A reason is required';
  END IF;
  PERFORM pg_advisory_xact_lock(710113631);
  SELECT account_id INTO STRICT v_account FROM public.account_credentials WHERE lower(nickname) = lower(p_nickname);
  FOR i IN 0..31 LOOP
    CONTINUE WHEN i % 16 = 6;  -- carries the UUID version bits
    EXIT WHEN length(v_code) = 15;
    v_code := v_code || substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', (get_byte(v_random, i) & 31) + 1, 1);
  END LOOP;
  UPDATE public.accounts SET operator_role_version = operator_role_version + 1
    WHERE account_id = v_account RETURNING operator_role_version INTO v_version;
  PERFORM public.put_operator_enrollment(NULL, v_account, v_version, btrim(p_reason), sha256(convert_to(v_code, 'UTF8')));
  RETURN substr(v_code, 1, 5) || '-' || substr(v_code, 6, 5) || '-' || substr(v_code, 11, 5);
END;
$$;

-- The first enrollment needs the unexpired code, used once. Tries count through begin_operator_code before this runs.
CREATE FUNCTION enroll_operator_code(p_account uuid, p_sealed text, p_digest bytea) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_credential public.account_credentials;
BEGIN
  SELECT * INTO v_credential FROM public.account_credentials WHERE account_id = p_account FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_account) THEN RETURN 'forbidden'; END IF;
  IF v_credential.totp_sealed IS NOT NULL THEN RETURN 'enrolled'; END IF;
  IF p_digest IS NULL OR v_credential.enroll_digest IS DISTINCT FROM p_digest
     OR v_credential.enroll_expires_at <= clock_timestamp() THEN
    RETURN 'code';
  END IF;
  UPDATE public.account_credentials SET totp_sealed = p_sealed, enroll_digest = NULL, enroll_expires_at = NULL
  WHERE account_id = p_account;
  RETURN 'saved';
END;
$$;

-- Code released before 038 enrolled without a code. That form now refuses; already enrolled operators sign in as before.
CREATE OR REPLACE FUNCTION enroll_operator_code(p_account uuid, p_sealed text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT false
$$;

REVOKE EXECUTE ON FUNCTION put_operator_enrollment(uuid, uuid, integer, text, bytea),
  change_operator_role(uuid, uuid, text, boolean, integer, text, bytea),
  issue_operator_enrollment(uuid, uuid, integer, text, bytea), issue_operator_enrollment_by_owner(text, text),
  enroll_operator_code(uuid, text, bytea) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (38);
