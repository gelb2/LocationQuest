-- Pausing a place and cancelling its open missions in one transaction, and pausing several places from one source version with
-- one reason. Rules: SOURCE-PIPELINE-CANON.md#새-판본-비교 · PLACE-DATA-CANON.md

-- The web called change_place_availability and then cancel_place_missions as two statements, so a failure between them left a
-- paused place with missions still open. This does both or neither.
CREATE FUNCTION set_place_availability(p_actor uuid, p_place uuid, p_pause boolean, p_reason text, p_stop_active boolean)
RETURNS TABLE (outcome text, stopped integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_outcome text;
BEGIN
  IF p_stop_active IS NULL OR (p_stop_active AND p_pause IS DISTINCT FROM true) THEN RETURN QUERY SELECT 'invalid'::text, 0; RETURN; END IF;
  v_outcome := public.change_place_availability(p_actor, p_place, p_pause, p_reason);
  IF v_outcome NOT IN ('changed', 'unchanged') OR NOT p_stop_active THEN RETURN QUERY SELECT v_outcome, 0; RETURN; END IF;
  RETURN QUERY SELECT v_outcome, public.cancel_place_missions(p_actor, p_place, p_reason);
END;
$$;

-- Each place comes with the public version the operator looked at. If any place is gone or has a newer version, nothing changes.
-- Places are locked in ID order, so two batches over the same places wait in turn.
CREATE FUNCTION pause_places(p_actor uuid, p_places uuid[], p_versions uuid[], p_reason text, p_stop_active boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_place uuid;
  v_stale uuid[];
  v_results jsonb := '[]';
  v_outcome text;
  v_stopped integer;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'forbidden'); END IF;
  IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 OR p_stop_active IS NULL
     OR cardinality(p_places) NOT BETWEEN 1 AND 50 OR cardinality(p_versions) IS DISTINCT FROM cardinality(p_places)
     OR (SELECT count(DISTINCT place) FROM unnest(p_places) place) <> cardinality(p_places) OR array_position(p_places, NULL) IS NOT NULL THEN
    RETURN jsonb_build_object('outcome', 'invalid');
  END IF;
  PERFORM 1 FROM public.places WHERE place_id = ANY(p_places) ORDER BY place_id FOR NO KEY UPDATE;
  SELECT coalesce(array_agg(given.place_id ORDER BY given.place_id), '{}') INTO v_stale
  FROM unnest(p_places, p_versions) AS given(place_id, version_id)
  LEFT JOIN public.places place ON place.place_id = given.place_id AND place.status IN ('active', 'paused')
    AND place.current_public_version_id = given.version_id
  WHERE place.place_id IS NULL;
  IF cardinality(v_stale) > 0 THEN RETURN jsonb_build_object('outcome', 'stale_place_version', 'places', to_jsonb(v_stale)); END IF;
  FOR v_place IN SELECT place FROM unnest(p_places) place ORDER BY place LOOP
    v_outcome := public.change_place_availability(p_actor, v_place, true, p_reason);
    v_stopped := CASE WHEN p_stop_active THEN public.cancel_place_missions(p_actor, v_place, p_reason) ELSE 0 END;
    v_results := v_results || jsonb_build_object('placeId', v_place, 'outcome', v_outcome, 'stopped', v_stopped);
  END LOOP;
  RETURN jsonb_build_object('outcome', 'done', 'places', v_results);
END;
$$;
REVOKE EXECUTE ON FUNCTION set_place_availability(uuid,uuid,boolean,text,boolean), pause_places(uuid,uuid[],uuid[],text,boolean) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (42);
