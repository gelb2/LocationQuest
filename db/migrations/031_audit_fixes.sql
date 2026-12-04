BEGIN;

-- A photo being submitted while its account closes is either seen here or refused afterwards.
CREATE OR REPLACE FUNCTION close_account(p_account uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.accounts WHERE account_id = p_account AND closed_at IS NULL FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_account) THEN RETURN 'operator'; END IF;
  PERFORM 1 FROM public.quest_issues issue JOIN public.program_participations participant USING (participation_id)
    WHERE participant.account_id = p_account ORDER BY issue.issue_id FOR UPDATE OF issue;
  IF EXISTS (
    SELECT 1 FROM public.program_participations JOIN public.quest_issues USING (participation_id)
    JOIN public.quest_submissions USING (issue_id) JOIN public.evidence_files USING (submission_id)
    WHERE account_id = p_account AND inspection_state <> 'removed'
  ) THEN RETURN 'photos_left'; END IF;
  UPDATE public.quest_issues issue SET state = 'cancelled', cancel_reason = '계정을 지웠습니다.', state_version = issue.state_version + 1
    FROM public.program_participations participant
    WHERE participant.account_id = p_account AND issue.participation_id = participant.participation_id AND issue.state IN ('issued', 'needs_resubmission');
  PERFORM public.answer_location(p_account, false);
  DELETE FROM public.participant_web_identities WHERE account_id = p_account;
  DELETE FROM public.account_credentials WHERE account_id = p_account;
  UPDATE public.accounts SET sns_ids = '{}', location_agreed = NULL, location_answered_at = NULL, closed_at = clock_timestamp()
    WHERE account_id = p_account;
  RETURN 'closed';
END;
$$;

DO $$
DECLARE
  change record;
  definition text;
BEGIN
  FOR change IN SELECT * FROM (VALUES
    -- Removing a photo or its distance does not hide that its participant was just at that place. The automatic approval says so.
    ('photo_hold(uuid)'::regprocedure, 'AND session.distance_m <= 15',
      'AND (session.distance_m <= 15 OR EXISTS (SELECT 1 FROM public.quest_reviews review
        WHERE review.submission_id = photo.submission_id AND review.reviewer_id = ''00000000-0000-4000-8000-000000000015''))'),
    -- A sign-in that started before the account closed cannot be attached to it.
    ('link_sns(uuid,text,text,text)'::regprocedure, 'WHERE account_id = p_account FOR UPDATE', 'WHERE account_id = p_account AND closed_at IS NULL FOR UPDATE'),
    ('register_nickname(uuid,text,text,bytea)'::regprocedure, 'WHERE account_id = p_account FOR UPDATE', 'WHERE account_id = p_account AND closed_at IS NULL FOR UPDATE'),
    ('locate_capture(uuid,uuid,uuid,double precision,double precision,real)'::regprocedure, 'AND issue.issue_id = p_issue AND participant.account_id = p_account',
      'AND issue.issue_id = p_issue AND participant.account_id = p_account
      AND (SELECT location_agreed IS NOT FALSE FROM public.accounts WHERE account_id = p_account)')
  ) AS listed (target, old, new) LOOP
    definition := pg_get_functiondef(change.target);
    IF strpos(definition, change.old) = 0 THEN RAISE EXCEPTION 'Unexpected definition of %', change.target; END IF;
    EXECUTE replace(definition, change.old, change.new);
  END LOOP;
END;
$$;

INSERT INTO schema_migrations (version) VALUES (31);

COMMIT;
