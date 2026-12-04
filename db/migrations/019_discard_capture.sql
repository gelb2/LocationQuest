BEGIN;

CREATE FUNCTION discard_capture(p_account uuid, p_issue uuid, p_session uuid)
RETURNS TABLE (outcome text, object_key uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_object uuid;
BEGIN
  PERFORM 1 FROM public.quest_issues issue
  JOIN public.program_participations participant USING (participation_id)
  JOIN public.capture_sessions session USING (issue_id)
  WHERE issue.issue_id = p_issue AND participant.account_id = p_account AND session.capture_session_id = p_session
  FOR UPDATE OF issue;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::uuid; RETURN; END IF;
  UPDATE public.capture_sessions session SET state = 'expired'
  WHERE session.capture_session_id = p_session AND session.state = 'open' RETURNING session.object_key INTO v_object;
  RETURN QUERY SELECT (CASE WHEN v_object IS NULL THEN 'closed' ELSE 'discarded' END), v_object;
END;
$$;
REVOKE EXECUTE ON FUNCTION discard_capture(uuid,uuid,uuid) FROM PUBLIC;

COMMIT;
