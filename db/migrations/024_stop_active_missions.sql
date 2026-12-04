BEGIN;

ALTER TABLE quest_issues ADD COLUMN cancel_reason text CHECK (char_length(cancel_reason) BETWEEN 1 AND 500);
ALTER TABLE quest_issues ADD CHECK (cancel_reason IS NULL OR state = 'cancelled');

CREATE FUNCTION cancel_place_missions(p_actor uuid, p_place uuid, p_reason text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  entry record;
  stopped integer := 0;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN RETURN -1; END IF;
  FOR entry IN
    SELECT issue.issue_id, issue.state, issue.state_version FROM public.quest_issues issue
    JOIN public.quest_definitions definition USING (definition_id)
    WHERE definition.place_id = p_place AND issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at >= clock_timestamp()
    ORDER BY issue.issue_id FOR UPDATE OF issue
  LOOP
    UPDATE public.quest_issues SET state = 'cancelled', cancel_reason = btrim(p_reason), state_version = entry.state_version + 1
      WHERE issue_id = entry.issue_id;
    INSERT INTO public.quest_events VALUES (entry.issue_id, entry.state_version + 1, entry.state, 'cancelled', p_actor, clock_timestamp());
    stopped := stopped + 1;
  END LOOP;
  RETURN stopped;
END;
$$;
REVOKE EXECUTE ON FUNCTION cancel_place_missions(uuid,uuid,text) FROM PUBLIC;

COMMIT;
