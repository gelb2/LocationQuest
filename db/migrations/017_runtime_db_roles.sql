BEGIN;

CREATE FUNCTION expire_owned_quest(p_issue uuid, p_account uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  UPDATE public.quest_issues issue SET state = 'expired', state_version = issue.state_version + 1
  FROM public.program_participations participant
  WHERE issue.issue_id = p_issue AND issue.participation_id = participant.participation_id
    AND participant.account_id = p_account AND issue.state IN ('issued', 'needs_resubmission')
    AND issue.deadline_at < clock_timestamp()
$$;

CREATE FUNCTION lock_course_program(p_program uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.programs WHERE program_id = p_program FOR UPDATE;
  RETURN FOUND;
END;
$$;

CREATE FUNCTION lock_course_sources(p_places uuid[], p_items uuid[], p_observations uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.places WHERE place_id = ANY(p_places) ORDER BY place_id FOR SHARE;
  PERFORM 1 FROM public.place_items WHERE item_id = ANY(p_items) ORDER BY item_id FOR SHARE;
  PERFORM 1 FROM public.place_observations WHERE observation_id = ANY(p_observations) ORDER BY observation_id FOR SHARE;
END;
$$;

DO $$
DECLARE
  endpoint regprocedure;
BEGIN
  FOREACH endpoint IN ARRAY ARRAY[
    'public.issue_next_quest(uuid,uuid,text,bytea)'::regprocedure,
    'public.open_capture(uuid,uuid,text)'::regprocedure,
    'public.finalize_evidence(uuid,uuid,uuid,text,bytea,uuid,text,bytea,integer,text)'::regprocedure,
    'public.review_evidence(uuid,uuid,integer,text,text,text)'::regprocedure,
    'public.claim_test_reward(uuid,uuid)'::regprocedure,
    'public.submit_place(uuid,text,uuid,uuid,jsonb,text)'::regprocedure,
    'public.review_place_submission(uuid,uuid,text,text,text)'::regprocedure,
    'public.expire_due_quests(integer)'::regprocedure,
    'public.take_evidence_job()'::regprocedure,
    'public.finish_evidence_job(uuid,uuid,text,text,text)'::regprocedure
  ] LOOP
    EXECUTE format('ALTER FUNCTION %s SECURITY DEFINER', endpoint);
    EXECUTE format('ALTER FUNCTION %s SET search_path = pg_catalog, public, pg_temp', endpoint);
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION
  issue_next_quest(uuid,uuid,text), issue_next_quest(uuid,uuid,text,bytea),
  quest_offer_for_run(uuid,uuid), next_quest_offer(uuid,uuid,timestamptz),
  quest_offer_exclusion(text,boolean,boolean,boolean,timestamptz,timestamptz,timestamptz),
  quest_inventory(text,uuid,uuid), merge_quest_identity(uuid,uuid),
  expire_owned_quest(uuid,uuid), expire_due_quests(integer),
  open_capture(uuid,uuid,text), finalize_evidence(uuid,uuid,uuid,text,bytea,uuid,text,bytea,integer,text),
  review_evidence(uuid,uuid,integer,text,text,text), claim_test_reward(uuid,uuid),
  submit_place(uuid,text,uuid,uuid,jsonb,text), review_place_submission(uuid,uuid,text,text,text),
  lock_course_program(uuid), lock_course_sources(uuid[],uuid[],uuid[]), take_evidence_job(),
  finish_evidence_job(uuid,uuid,text,text), finish_evidence_job(uuid,uuid,text,text,text), mark_exhausted_evidence_inspection()
FROM PUBLIC;

ALTER FUNCTION quest_offer_for_run(uuid,uuid) SECURITY DEFINER;
ALTER FUNCTION quest_offer_for_run(uuid,uuid) SET search_path = pg_catalog, public, pg_temp;

COMMIT;
