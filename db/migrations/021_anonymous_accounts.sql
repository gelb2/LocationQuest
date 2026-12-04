BEGIN;

ALTER TABLE accounts ADD COLUMN created_at timestamptz NOT NULL DEFAULT clock_timestamp();
ALTER TABLE accounts ADD COLUMN sns_ids text[] NOT NULL DEFAULT '{}';
CREATE INDEX accounts_sns_ids ON accounts USING gin (sns_ids);
ALTER TABLE programs ADD COLUMN open_join boolean NOT NULL DEFAULT false;

CREATE TABLE account_credentials (
  account_id uuid PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
  nickname text NOT NULL CHECK (char_length(nickname) BETWEEN 2 AND 20),
  password_hash text NOT NULL,
  recovery_digest bytea NOT NULL CHECK (octet_length(recovery_digest) = 32),
  login_attempts integer NOT NULL DEFAULT 0,
  login_window timestamptz NOT NULL DEFAULT clock_timestamp(),
  totp_sealed text,
  totp_step bigint NOT NULL DEFAULT 0,
  totp_attempts integer NOT NULL DEFAULT 0,
  totp_window timestamptz NOT NULL DEFAULT clock_timestamp(),
  operator_ready boolean GENERATED ALWAYS AS (totp_sealed IS NOT NULL) STORED
);
CREATE UNIQUE INDEX account_credentials_nickname ON account_credentials (lower(nickname));

CREATE FUNCTION create_anonymous_account() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_account uuid;
BEGIN
  INSERT INTO public.accounts DEFAULT VALUES RETURNING account_id INTO v_account;
  INSERT INTO public.participant_web_identities (issuer, subject, account_id) VALUES ('anonymous', v_account::text, v_account);
  RETURN v_account;
END;
$$;

CREATE FUNCTION register_nickname(p_account uuid, p_nickname text, p_password text, p_recovery bytea) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.accounts WHERE account_id = p_account FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF EXISTS (SELECT 1 FROM public.account_credentials WHERE account_id = p_account) THEN RETURN 'registered'; END IF;
  INSERT INTO public.account_credentials (account_id, nickname, password_hash, recovery_digest)
    VALUES (p_account, p_nickname, p_password, p_recovery) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN 'taken'; END IF;
  INSERT INTO public.participant_web_identities (issuer, subject, account_id)
    VALUES ('anonymous', p_account::text, p_account) ON CONFLICT DO NOTHING;
  RETURN 'saved';
END;
$$;

-- Each attempt is counted before the password is compared, so parallel guesses share one limit.
CREATE FUNCTION begin_nickname_login(p_nickname text)
RETURNS TABLE (account_id uuid, password_hash text) LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  UPDATE public.account_credentials credential SET
    login_attempts = CASE WHEN login_window < clock_timestamp() - interval '5 minutes' THEN 1 ELSE login_attempts + 1 END,
    login_window = CASE WHEN login_window < clock_timestamp() - interval '5 minutes' THEN clock_timestamp() ELSE login_window END
  WHERE lower(nickname) = lower(p_nickname)
    AND (login_attempts < 10 OR login_window < clock_timestamp() - interval '5 minutes')
  RETURNING credential.account_id, credential.password_hash
$$;

CREATE FUNCTION finish_nickname_login(p_account uuid, p_hash text) RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  UPDATE public.account_credentials SET login_attempts = 0 WHERE account_id = p_account AND password_hash = p_hash
$$;

CREATE FUNCTION recover_nickname(p_nickname text, p_recovery bytea, p_password text, p_next bytea) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_account uuid;
BEGIN
  UPDATE public.account_credentials SET password_hash = p_password, recovery_digest = p_next, login_attempts = 0
  WHERE lower(nickname) = lower(p_nickname) AND recovery_digest = p_recovery RETURNING account_id INTO v_account;
  IF FOUND THEN DELETE FROM public.participant_web_sessions WHERE account_id = v_account; END IF;
  RETURN v_account;
END;
$$;

CREATE FUNCTION link_sns(p_account uuid, p_type text, p_issuer text, p_subject text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_owner uuid;
BEGIN
  IF p_type !~ '^[a-z0-9.-]{1,60}$' OR p_issuer IN ('anonymous') THEN RETURN 'invalid'; END IF;
  PERFORM 1 FROM public.accounts WHERE account_id = p_account FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  INSERT INTO public.participant_web_identities (issuer, subject, account_id)
    VALUES (p_issuer, p_subject, p_account) ON CONFLICT (issuer, subject) DO NOTHING;
  SELECT account_id INTO v_owner FROM public.participant_web_identities WHERE issuer = p_issuer AND subject = p_subject;
  IF v_owner <> p_account THEN RETURN 'taken'; END IF;
  UPDATE public.accounts SET sns_ids = array_append(sns_ids, p_type || ':' || p_subject)
    WHERE account_id = p_account AND NOT sns_ids @> ARRAY[p_type || ':' || p_subject];
  RETURN 'linked';
END;
$$;

CREATE FUNCTION join_open_program(p_account uuid, p_program uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  INSERT INTO public.program_participations (program_id, account_id, registered_by, registered_at)
  SELECT program_id, p_account, p_account, clock_timestamp() FROM public.programs WHERE program_id = p_program AND open_join
  ON CONFLICT (program_id, account_id) DO NOTHING;
  RETURN EXISTS (SELECT 1 FROM public.program_participations WHERE program_id = p_program AND account_id = p_account);
END;
$$;

CREATE FUNCTION enroll_operator_code(p_account uuid, p_sealed text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH saved AS (
    UPDATE public.account_credentials SET totp_sealed = p_sealed
    WHERE account_id = p_account AND totp_sealed IS NULL
      AND EXISTS (SELECT 1 FROM public.account_roles role WHERE role.account_id = p_account)
    RETURNING 1
  ) SELECT EXISTS (SELECT 1 FROM saved)
$$;

CREATE FUNCTION begin_operator_code(p_account uuid) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  UPDATE public.account_credentials SET
    totp_attempts = CASE WHEN totp_window < clock_timestamp() - interval '5 minutes' THEN 1 ELSE totp_attempts + 1 END,
    totp_window = CASE WHEN totp_window < clock_timestamp() - interval '5 minutes' THEN clock_timestamp() ELSE totp_window END
  WHERE account_id = p_account AND (totp_attempts < 5 OR totp_window < clock_timestamp() - interval '5 minutes')
  RETURNING totp_sealed
$$;

CREATE FUNCTION finish_operator_code(p_account uuid, p_session bytea, p_step bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  UPDATE public.account_credentials SET totp_step = p_step, totp_attempts = 0
  WHERE account_id = p_account AND totp_sealed IS NOT NULL AND totp_step < p_step;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.participant_web_sessions SET operator_acr = 'totp', operator_authenticated_at = clock_timestamp()
  WHERE token_digest = p_session AND account_id = p_account AND expires_at > clock_timestamp();
  RETURN FOUND;
END;
$$;

-- Run once by the database owner after the first administrator has registered a nickname.
CREATE FUNCTION grant_first_super_admin(p_nickname text, p_reason text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_account uuid;
BEGIN
  SELECT account_id INTO STRICT v_account FROM public.account_credentials WHERE lower(nickname) = lower(p_nickname);
  RETURN public.bootstrap_operator('anonymous', v_account::text, p_reason);
END;
$$;

DROP FUNCTION create_quest_program(uuid, uuid, text);
CREATE FUNCTION create_quest_program(p_actor uuid, p_program uuid, p_name text, p_open boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'quest_publisher' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_program IS NULL OR p_open IS NULL OR p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 120 THEN RETURN 'invalid'; END IF;
  INSERT INTO public.programs (program_id, name, created_by, created_at, open_join)
    VALUES (p_program, btrim(p_name), p_actor, clock_timestamp(), p_open) ON CONFLICT (program_id) DO NOTHING;
  IF FOUND THEN RETURN 'created'; END IF;
  IF EXISTS (SELECT 1 FROM public.programs WHERE program_id = p_program AND name = btrim(p_name)
    AND created_by = p_actor AND open_join = p_open) THEN RETURN 'existing'; END IF;
  RETURN 'conflict';
END;
$$;

REVOKE EXECUTE ON FUNCTION create_anonymous_account(), register_nickname(uuid,text,text,bytea), begin_nickname_login(text),
  finish_nickname_login(uuid,text), recover_nickname(text,bytea,text,bytea), link_sns(uuid,text,text,text),
  join_open_program(uuid,uuid), enroll_operator_code(uuid,text), begin_operator_code(uuid),
  finish_operator_code(uuid,bytea,bigint), grant_first_super_admin(text,text), create_quest_program(uuid,uuid,text,boolean) FROM PUBLIC;

COMMIT;
