-- Operations switches: stop all new missions, stop place reports, turn automatic photo approval off. A super administrator changes
-- them with a reason; the revision and the record are saved together. Rules: OPERATOR-SECURITY-CANON.md#운영-스위치

CREATE TABLE operations_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  issuance_paused boolean NOT NULL DEFAULT false,
  reports_paused boolean NOT NULL DEFAULT false,
  auto_approve boolean NOT NULL DEFAULT true,
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_by uuid REFERENCES accounts,
  updated_at timestamptz,
  CHECK ((updated_by IS NULL) = (updated_at IS NULL))
);
INSERT INTO operations_settings DEFAULT VALUES;

CREATE TABLE operations_settings_audit (
  revision integer PRIMARY KEY CHECK (revision >= 2),
  issuance_paused boolean NOT NULL,
  reports_paused boolean NOT NULL,
  auto_approve boolean NOT NULL,
  actor_id uuid NOT NULL REFERENCES accounts,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  changed_at timestamptz NOT NULL
);

-- The issuance lock waits for acceptances already past it, so no mission is issued after a stop commits.
CREATE FUNCTION change_operations_settings(p_actor uuid, p_revision integer, p_issuance_paused boolean, p_reports_paused boolean,
  p_auto_approve boolean, p_reason text)
RETURNS TABLE (outcome text, current_revision integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_current public.operations_settings%ROWTYPE;
  v_now timestamptz;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::integer; RETURN; END IF;
  IF p_revision IS NULL OR p_issuance_paused IS NULL OR p_reports_paused IS NULL OR p_auto_approve IS NULL
     OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::integer; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(710113628);
  SELECT * INTO v_current FROM public.operations_settings FOR UPDATE;
  IF v_current.revision <> p_revision THEN RETURN QUERY SELECT 'stale'::text, v_current.revision; RETURN; END IF;
  IF (v_current.issuance_paused, v_current.reports_paused, v_current.auto_approve) = (p_issuance_paused, p_reports_paused, p_auto_approve) THEN
    RETURN QUERY SELECT 'unchanged'::text, v_current.revision; RETURN;
  END IF;
  v_now := clock_timestamp();
  UPDATE public.operations_settings SET issuance_paused = p_issuance_paused, reports_paused = p_reports_paused,
    auto_approve = p_auto_approve, revision = v_current.revision + 1, updated_by = p_actor, updated_at = v_now;
  INSERT INTO public.operations_settings_audit
    VALUES (v_current.revision + 1, p_issuance_paused, p_reports_paused, p_auto_approve, p_actor, btrim(p_reason), v_now);
  RETURN QUERY SELECT 'changed'::text, v_current.revision + 1;
END;
$$;
REVOKE EXECUTE ON FUNCTION change_operations_settings(uuid,integer,boolean,boolean,boolean,text) FROM PUBLIC;

-- Automatic approval reads the switch on each run. Off, photos taken within 15 m wait for an operator like the others.
CREATE OR REPLACE FUNCTION approve_located_evidence(p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  entry record;
  approved integer := 0;
  v_hold text;
  v_now timestamptz;
BEGIN
  IF NOT (SELECT auto_approve FROM public.operations_settings) THEN RETURN 0; END IF;
  FOR entry IN
    SELECT issue.issue_id, issue.participation_id, issue.state_version, submission.submission_id
    FROM public.quest_issues issue
    JOIN public.quest_submissions submission USING (issue_id)
    JOIN public.evidence_files file USING (submission_id)
    JOIN public.capture_sessions session ON session.capture_session_id = submission.capture_session_id
    WHERE issue.state = 'in_review' AND submission.status = 'pending' AND submission.hold IS NULL
      AND file.inspection_state = 'ready' AND session.distance_m <= 15 AND session.accuracy_m <= 30
    ORDER BY submission.accepted_at LIMIT least(greatest(p_limit, 0), 100)
    FOR UPDATE OF issue, submission SKIP LOCKED
  LOOP
    v_hold := public.photo_hold(entry.submission_id);
    IF v_hold IS NOT NULL THEN
      UPDATE public.quest_submissions SET hold = v_hold WHERE submission_id = entry.submission_id;
      CONTINUE;
    END IF;
    v_now := clock_timestamp();
    INSERT INTO public.quest_reviews (issue_id, submission_id, reviewer_id, request_key, state_version, decision, reason, reviewed_at)
    VALUES (entry.issue_id, entry.submission_id, '00000000-0000-4000-8000-000000000015', 'location',
      entry.state_version + 1, 'approved', '촬영 지점 15m 안에서 찍은 사진입니다.', v_now);
    UPDATE public.quest_submissions SET status = 'approved' WHERE submission_id = entry.submission_id;
    UPDATE public.quest_issues SET state = 'approved', state_version = entry.state_version + 1 WHERE issue_id = entry.issue_id;
    INSERT INTO public.quest_events VALUES (entry.issue_id, entry.state_version + 1, 'in_review', 'approved',
      '00000000-0000-4000-8000-000000000015', v_now);
    INSERT INTO public.test_reward_awards (issue_id, participation_id) VALUES (entry.issue_id, entry.participation_id);
    approved := approved + 1;
  END LOOP;
  RETURN approved;
END;
$$;

-- New missions read the switch after the issuance lock; a mission already received opens as before. Place reports read it after the
-- replay check, so a report sent again before the stop still gets its receipt. Publishing by a place administrator is not a report.
DO $$
DECLARE
  change record;
  definition text;
BEGIN
  FOR change IN SELECT * FROM (VALUES
    ('issue_next_quest(uuid,uuid,text,bytea)'::regprocedure, E'    v_outcome := ''open'';\n  ELSE\n',
      E'    v_outcome := ''open'';\n  ELSE\n    IF (SELECT issuance_paused FROM operations_settings) THEN\n      RETURN QUERY SELECT ''paused''::text, NULL::uuid;\n      RETURN;\n    END IF;\n'),
    ('submit_place(uuid,text,uuid,uuid,jsonb,text)'::regprocedure, E'  IF p_place IS NOT NULL AND NOT EXISTS (',
      E'  IF p_publish_reason IS NULL AND (SELECT reports_paused FROM operations_settings) THEN\n    RETURN QUERY SELECT ''reports_paused''::text, NULL::uuid; RETURN;\n  END IF;\n  IF p_place IS NOT NULL AND NOT EXISTS (')
  ) AS listed (target, old, new) LOOP
    definition := pg_get_functiondef(change.target);
    IF cardinality(string_to_array(definition, change.old)) <> 2 THEN RAISE EXCEPTION 'Unexpected definition of %', change.target; END IF;
    EXECUTE replace(definition, change.old, change.new);
  END LOOP;
END;
$$;

INSERT INTO schema_migrations (version) VALUES (39);
