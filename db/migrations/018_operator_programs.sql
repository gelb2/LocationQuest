BEGIN;

ALTER TABLE programs ADD COLUMN name text CHECK (char_length(name) BETWEEN 1 AND 120);
ALTER TABLE programs ADD COLUMN created_by uuid REFERENCES accounts;
ALTER TABLE programs ADD COLUMN created_at timestamptz;
ALTER TABLE programs ADD CHECK ((name IS NULL) = (created_by IS NULL) AND (name IS NULL) = (created_at IS NULL));

ALTER TABLE program_participations ADD COLUMN registered_by uuid REFERENCES accounts;
ALTER TABLE program_participations ADD COLUMN registered_at timestamptz;
ALTER TABLE program_participations ADD CHECK ((registered_by IS NULL) = (registered_at IS NULL));

CREATE FUNCTION create_quest_program(p_actor uuid, p_program uuid, p_name text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'quest_publisher' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_program IS NULL OR p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 120 THEN RETURN 'invalid'; END IF;
  INSERT INTO public.programs (program_id, name, created_by, created_at)
    VALUES (p_program, btrim(p_name), p_actor, clock_timestamp()) ON CONFLICT (program_id) DO NOTHING;
  IF FOUND THEN RETURN 'created'; END IF;
  IF EXISTS (SELECT 1 FROM public.programs WHERE program_id = p_program AND name = btrim(p_name) AND created_by = p_actor) THEN
    RETURN 'existing';
  END IF;
  RETURN 'conflict';
END;
$$;
REVOKE EXECUTE ON FUNCTION create_quest_program(uuid,uuid,text) FROM PUBLIC;

CREATE FUNCTION register_quest_participant(p_actor uuid, p_program uuid, p_account uuid)
RETURNS TABLE (outcome text, id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::uuid; RETURN; END IF;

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
REVOKE EXECUTE ON FUNCTION register_quest_participant(uuid,uuid,uuid) FROM PUBLIC;

COMMIT;
