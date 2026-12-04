BEGIN;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;

ALTER TABLE accounts ADD COLUMN operator_role_version integer NOT NULL DEFAULT 1
  CHECK (operator_role_version > 0);

ALTER TABLE account_roles DROP CONSTRAINT account_roles_role_check;
ALTER TABLE account_roles ADD CONSTRAINT account_roles_role_check CHECK (
  role IN ('place_admin', 'quest_reviewer', 'reward_admin', 'quest_editor', 'quest_publisher', 'super_admin')
);
CREATE INDEX account_roles_by_role ON account_roles (role, account_id);

ALTER TABLE participant_web_sessions ADD COLUMN operator_acr text;
ALTER TABLE participant_web_sessions ADD COLUMN operator_authenticated_at timestamptz;
ALTER TABLE participant_web_sessions ADD CHECK ((operator_acr IS NULL) = (operator_authenticated_at IS NULL));

CREATE TABLE operator_role_audit (
  audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES accounts,
  account_id uuid NOT NULL REFERENCES accounts,
  role text NOT NULL,
  granted boolean NOT NULL,
  role_version integer NOT NULL,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 300),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (account_id, role_version)
);

CREATE FUNCTION change_operator_role(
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
REVOKE EXECUTE ON FUNCTION change_operator_role(uuid, uuid, text, boolean, integer, text) FROM PUBLIC;

CREATE FUNCTION bootstrap_operator(p_issuer text, p_subject text, p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_account uuid;
  v_version integer;
BEGIN
  PERFORM pg_advisory_xact_lock(710113631);
  IF EXISTS (SELECT 1 FROM public.account_roles WHERE role = 'super_admin') THEN
    RAISE EXCEPTION 'A super administrator already exists';
  END IF;
  IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'A reason is required';
  END IF;
  SELECT account_id INTO STRICT v_account FROM public.participant_web_identities
    WHERE issuer = p_issuer AND subject = p_subject FOR SHARE;
  INSERT INTO public.account_roles (account_id, role) VALUES (v_account, 'super_admin');
  UPDATE public.accounts SET operator_role_version = operator_role_version + 1
    WHERE account_id = v_account RETURNING operator_role_version INTO v_version;
  INSERT INTO public.operator_role_audit (account_id, role, granted, role_version, reason)
    VALUES (v_account, 'super_admin', true, v_version, btrim(p_reason));
  RETURN v_account;
END;
$$;
REVOKE EXECUTE ON FUNCTION bootstrap_operator(text, text, text) FROM PUBLIC;

COMMIT;
