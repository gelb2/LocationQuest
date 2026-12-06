-- 055 뒤 운영자 계정의 남은 일: 기록에서 예전 참가자 계정을 `참가자 <닉네임>`으로 구분하고, 지금 주지 않는 역할(reward_admin)도 CMS에서
-- 철회하게 하고, 혼자인 최고관리자가 인증 앱을 잃었을 때 기록이 남는 DB 소유자의 해제 함수를 더한다.
-- 정본: OPERATOR-SECURITY-CANON.md#최고관리자-계정 · OPERATOR-SECURITY-CANON.md#변경접속-기록
-- 이전 코드와 함께 돈다: 두 함수는 같은 인수와 같은 결과 형식으로 본문만 바꾸고, 새 함수는 웹 실행 역할에 주지 않는다. 행은 바꾸지 않는다.

-- The name the operator screens show: the operator's username, or for a participant account (an operator before 055) `참가자 <nickname>`.
-- 055 named a moved operator account after the nickname, so without the word both accounts read the same in the records.
CREATE OR REPLACE FUNCTION account_name(p_account uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT coalesce((SELECT username FROM public.operator_accounts WHERE account_id = p_account),
                  (SELECT '참가자 ' || nickname FROM public.account_credentials WHERE account_id = p_account))
$$;

-- A role is given only from the five given now. Revoking takes any role an account still holds: 055 moved reward_admin off participant
-- accounts with the other roles, and 055's version of this function refused it, so the CMS could not take it away.
CREATE OR REPLACE FUNCTION change_operator_account_role(
  p_actor uuid, p_target uuid, p_role text, p_grant boolean, p_version integer, p_reason text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_version integer;
BEGIN
  IF p_grant IS NULL OR p_role IS NULL OR char_length(p_role) NOT BETWEEN 1 AND 40
     OR (p_grant AND p_role NOT IN ('place_admin', 'quest_reviewer', 'quest_editor', 'quest_publisher', 'super_admin'))
     OR p_version IS NULL OR p_version < 1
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

-- Run by the database owner from scripts/reset-operator-authenticator.mjs only: when the only super administrator lost the authenticator,
-- nobody can remove it in the CMS. Like reset_operator_totp, the role version goes up, the sealed secret goes, the account's operator
-- sessions close, and operator_enrollment_audit keeps it with no actor (the database owner). Returns the number of sessions closed.
CREATE FUNCTION remove_operator_authenticator(p_username text, p_reason text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_account uuid;
  v_enrolled boolean;
  v_version integer;
  v_closed integer;
BEGIN
  IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'A reason is required'; END IF;
  PERFORM pg_advisory_xact_lock(710113631);
  SELECT account_id, totp_sealed IS NOT NULL INTO v_account, v_enrolled FROM public.operator_accounts
    WHERE username = lower(btrim(coalesce(p_username, ''))) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No operator account has that username'; END IF;
  IF NOT v_enrolled THEN RAISE EXCEPTION 'The operator account has no authenticator'; END IF;
  UPDATE public.accounts SET operator_role_version = operator_role_version + 1 WHERE account_id = v_account
    RETURNING operator_role_version INTO v_version;
  UPDATE public.operator_accounts SET totp_sealed = NULL, totp_step = 0 WHERE account_id = v_account;
  DELETE FROM public.operator_sessions WHERE account_id = v_account;
  GET DIAGNOSTICS v_closed = ROW_COUNT;
  INSERT INTO public.operator_enrollment_audit (actor_id, account_id, removed, role_version, reason, expires_at)
    VALUES (NULL, v_account, true, v_version, btrim(p_reason), NULL);
  RETURN v_closed;
END;
$$;

REVOKE EXECUTE ON FUNCTION remove_operator_authenticator(text, text) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (56);
