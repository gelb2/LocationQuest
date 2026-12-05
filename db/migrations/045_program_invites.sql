-- Invite codes for a program: only a keyed hash is stored, each code has an expiry and a number of uses, and it can be revoked.
-- Rules: OPERATOR-SECURITY-CANON.md#초대-코드

CREATE TABLE program_invites (
  invite_id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES programs,
  code_digest bytea NOT NULL UNIQUE CHECK (octet_length(code_digest) = 32),
  max_uses integer NOT NULL CHECK (max_uses BETWEEN 1 AND 1000),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0 AND used_count <= max_uses),
  expires_at timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES accounts,
  created_at timestamptz NOT NULL,
  revoked_by uuid REFERENCES accounts,
  revoked_at timestamptz,
  revoke_reason text CHECK (char_length(revoke_reason) BETWEEN 1 AND 500),
  CHECK ((revoked_by IS NULL) = (revoked_at IS NULL) AND (revoked_at IS NULL) = (revoke_reason IS NULL)),
  CHECK (expires_at > created_at)
);
CREATE INDEX program_invites_program ON program_invites (program_id, created_at DESC);

CREATE TABLE program_invite_redemptions (
  invite_id uuid NOT NULL REFERENCES program_invites,
  account_id uuid NOT NULL REFERENCES accounts,
  participation_id uuid NOT NULL REFERENCES program_participations,
  redeemed_at timestamptz NOT NULL,
  PRIMARY KEY (invite_id, account_id)
);

-- Codes that match no invite, per account, in an hour from the first. Codes carry 50 random bits; the limit stops guessing from one account.
CREATE TABLE program_invite_failures (
  account_id uuid PRIMARY KEY REFERENCES accounts,
  window_started_at timestamptz NOT NULL,
  failures integer NOT NULL CHECK (failures >= 0)
);

CREATE FUNCTION create_program_invite(p_actor uuid, p_invite uuid, p_program uuid, p_digest bytea, p_max_uses integer, p_expires_at timestamptz)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_invite IS NULL OR p_digest IS NULL OR octet_length(p_digest) <> 32 OR p_max_uses IS NULL OR p_max_uses NOT BETWEEN 1 AND 1000
     OR p_expires_at IS NULL OR p_expires_at <= clock_timestamp() OR p_expires_at > clock_timestamp() + interval '30 days' THEN RETURN 'invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.programs WHERE program_id = p_program) THEN RETURN 'not_found'; END IF;
  INSERT INTO public.program_invites (invite_id, program_id, code_digest, max_uses, expires_at, created_by, created_at)
  VALUES (p_invite, p_program, p_digest, p_max_uses, p_expires_at, p_actor, clock_timestamp()) ON CONFLICT DO NOTHING;
  RETURN CASE WHEN FOUND THEN 'created' ELSE 'conflict' END;
END;
$$;

CREATE FUNCTION revoke_program_invite(p_actor uuid, p_invite uuid, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN RETURN 'invalid'; END IF;
  UPDATE public.program_invites SET revoked_by = p_actor, revoked_at = clock_timestamp(), revoke_reason = btrim(p_reason)
  WHERE invite_id = p_invite AND revoked_at IS NULL;
  IF FOUND THEN RETURN 'revoked'; END IF;
  RETURN CASE WHEN EXISTS (SELECT 1 FROM public.program_invites WHERE invite_id = p_invite) THEN 'unchanged' ELSE 'not_found' END;
END;
$$;

-- One statement takes a use, so two people using the last one at once do not both get in. The same account again gets its first
-- result without taking a use, and so does an account already in the program by another way.
CREATE FUNCTION redeem_program_invite(p_account uuid, p_digest bytea)
RETURNS TABLE (outcome text, joined_program uuid, joined_participation uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_invite public.program_invites%ROWTYPE;
  v_taken uuid;
  v_participation uuid;
  v_failures integer;
  v_reason text;
BEGIN
  -- Requests from one account wait in turn.
  PERFORM 1 FROM public.accounts WHERE account_id = p_account AND closed_at IS NULL FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::uuid; RETURN; END IF;
  SELECT CASE WHEN window_started_at > clock_timestamp() - interval '1 hour' THEN failures ELSE 0 END INTO v_failures
  FROM public.program_invite_failures WHERE account_id = p_account;
  IF coalesce(v_failures, 0) >= 10 THEN RETURN QUERY SELECT 'too_many'::text, NULL::uuid, NULL::uuid; RETURN; END IF;

  SELECT * INTO v_invite FROM public.program_invites WHERE code_digest = p_digest;
  IF FOUND THEN
    SELECT redemption.participation_id INTO v_participation FROM public.program_invite_redemptions redemption
    WHERE redemption.invite_id = v_invite.invite_id AND redemption.account_id = p_account;
    IF NOT FOUND THEN
      SELECT participant.participation_id INTO v_participation FROM public.program_participations participant
      WHERE participant.program_id = v_invite.program_id AND participant.account_id = p_account;
    END IF;
    IF v_participation IS NOT NULL THEN
      RETURN QUERY SELECT 'existing'::text, v_invite.program_id, v_participation; RETURN;
    END IF;
    UPDATE public.program_invites SET used_count = used_count + 1
    WHERE invite_id = v_invite.invite_id AND revoked_at IS NULL AND expires_at > clock_timestamp() AND used_count < max_uses
    RETURNING invite_id INTO v_taken;
    IF v_taken IS NOT NULL THEN
      INSERT INTO public.program_participations (program_id, account_id, registered_by, registered_at)
      VALUES (v_invite.program_id, p_account, p_account, clock_timestamp()) ON CONFLICT DO NOTHING;
      SELECT participant.participation_id INTO v_participation FROM public.program_participations participant
      WHERE participant.program_id = v_invite.program_id AND participant.account_id = p_account;
      INSERT INTO public.program_invite_redemptions VALUES (v_taken, p_account, v_participation, clock_timestamp());
      RETURN QUERY SELECT 'joined'::text, v_invite.program_id, v_participation; RETURN;
    END IF;
    SELECT CASE WHEN invite.revoked_at IS NOT NULL THEN 'revoked' WHEN invite.expires_at <= clock_timestamp() THEN 'expired' ELSE 'used_up' END
    INTO v_reason FROM public.program_invites invite WHERE invite.invite_id = v_invite.invite_id;
    RETURN QUERY SELECT v_reason, NULL::uuid, NULL::uuid; RETURN;
  END IF;
  -- Only a code that matches no invite counts as a guess. Counts over an hour old are not needed and go a few at a time.
  DELETE FROM public.program_invite_failures WHERE account_id IN (SELECT old.account_id FROM public.program_invite_failures old
    WHERE old.window_started_at < clock_timestamp() - interval '1 hour' AND old.account_id <> p_account LIMIT 20);
  INSERT INTO public.program_invite_failures VALUES (p_account, clock_timestamp(), 1)
  ON CONFLICT (account_id) DO UPDATE SET
    failures = CASE WHEN program_invite_failures.window_started_at > clock_timestamp() - interval '1 hour' THEN program_invite_failures.failures + 1 ELSE 1 END,
    window_started_at = CASE WHEN program_invite_failures.window_started_at > clock_timestamp() - interval '1 hour'
      THEN program_invite_failures.window_started_at ELSE clock_timestamp() END;
  RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::uuid;
END;
$$;

-- Before a visitor without a session gets an account: whether the code would let them in now.
CREATE FUNCTION program_invite_state(p_digest bytea) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT coalesce((SELECT CASE WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN expires_at <= clock_timestamp() THEN 'expired'
      WHEN used_count >= max_uses THEN 'used_up' ELSE 'open' END
    FROM public.program_invites WHERE code_digest = p_digest), 'invalid')
$$;
REVOKE EXECUTE ON FUNCTION create_program_invite(uuid,uuid,uuid,bytea,integer,timestamptz), revoke_program_invite(uuid,uuid,text),
  redeem_program_invite(uuid,bytea), program_invite_state(bytea) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (45);
