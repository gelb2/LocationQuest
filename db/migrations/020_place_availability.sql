BEGIN;

CREATE TABLE place_availability_audit (
  audit_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES places,
  paused boolean NOT NULL,
  actor_id uuid NOT NULL REFERENCES accounts,
  reason text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE FUNCTION change_place_availability(p_actor uuid, p_place uuid, p_pause boolean, p_reason text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_status text;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_pause IS NULL OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN RETURN 'invalid'; END IF;
  SELECT status INTO v_status FROM public.places WHERE place_id = p_place FOR NO KEY UPDATE;
  IF v_status IS NULL OR v_status NOT IN ('active', 'paused') THEN RETURN 'not_found'; END IF;
  IF (v_status = 'paused') = p_pause THEN RETURN 'unchanged'; END IF;
  UPDATE public.places SET status = CASE WHEN p_pause THEN 'paused' ELSE 'active' END WHERE place_id = p_place;
  INSERT INTO public.place_availability_audit (place_id, paused, actor_id, reason)
    VALUES (p_place, p_pause, p_actor, btrim(p_reason));
  RETURN 'changed';
END;
$$;
REVOKE EXECUTE ON FUNCTION change_place_availability(uuid,uuid,boolean,text) FROM PUBLIC;

COMMIT;
