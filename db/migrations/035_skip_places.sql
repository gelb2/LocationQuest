BEGIN;

-- A participant passes over a place that cannot be photographed and gets the next mission. Rules: QUEST-COURSE-CANON.md#코스-정책
ALTER TABLE quest_issues DROP CONSTRAINT quest_issues_state_check;
ALTER TABLE quest_issues ADD CONSTRAINT quest_issues_state_check
  CHECK (state IN ('issued', 'in_review', 'approved', 'failed', 'needs_resubmission', 'expired', 'cancelled', 'skipped'));

-- One row each time a place is passed over. Operators count these per place.
CREATE TABLE quest_skips (
  issue_id uuid NOT NULL REFERENCES quest_issues,
  place_id uuid NOT NULL REFERENCES places,
  reason text NOT NULL CHECK (reason IN ('construction', 'closed', 'missing', 'unsafe')),
  skipped_at timestamptz NOT NULL,
  PRIMARY KEY (issue_id, skipped_at)
);
CREATE INDEX quest_skips_by_place ON quest_skips (place_id, skipped_at);

-- Only a mission still open for a photo can be passed over. Sending the same request again gives the same answer.
CREATE FUNCTION skip_quest(p_account uuid, p_issue uuid, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_issue record;
  v_now timestamptz;
BEGIN
  IF p_reason IS NULL OR p_reason NOT IN ('construction', 'closed', 'missing', 'unsafe') THEN RETURN 'invalid_request'; END IF;
  SELECT issue.issue_id, issue.state, issue.state_version, issue.deadline_at, definition.place_id INTO v_issue
  FROM public.quest_issues issue
  JOIN public.program_participations participant USING (participation_id)
  JOIN public.quest_definitions definition USING (definition_id)
  WHERE issue.issue_id = p_issue AND participant.account_id = p_account
  FOR UPDATE OF issue;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_issue.state = 'skipped' THEN RETURN 'skipped'; END IF;
  IF v_issue.state NOT IN ('issued', 'needs_resubmission') THEN RETURN 'state_changed'; END IF;
  v_now := clock_timestamp();
  IF v_issue.deadline_at < v_now THEN RETURN 'deadline_passed'; END IF;
  UPDATE public.quest_issues SET state = 'skipped', state_version = v_issue.state_version + 1 WHERE issue_id = p_issue;
  INSERT INTO public.quest_events VALUES (p_issue, v_issue.state_version + 1, v_issue.state, 'skipped', p_account, v_now);
  INSERT INTO public.quest_skips VALUES (p_issue, v_issue.place_id, p_reason, v_now);
  RETURN 'skipped';
END;
$$;
REVOKE EXECUTE ON FUNCTION skip_quest(uuid,uuid,text) FROM PUBLIC;

-- A place passed over comes back once, like a mission that ran out of time. Either way the second chance is used once.
CREATE OR REPLACE FUNCTION quest_retry_left(p_issue quest_issues, p_now timestamptz) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT (p_issue.state = 'skipped' OR p_issue.state IN ('issued', 'expired') AND p_issue.deadline_at < p_now
      AND NOT EXISTS (SELECT 1 FROM public.quest_submissions photo WHERE photo.issue_id = p_issue.issue_id))
    AND NOT EXISTS (SELECT 1 FROM public.quest_missed_attempts missed WHERE missed.issue_id = p_issue.issue_id)
$$;

INSERT INTO schema_migrations (version) VALUES (35);

COMMIT;
