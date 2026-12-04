BEGIN;

-- Only the distance from the photo point is kept. The reported coordinates are not stored.
ALTER TABLE capture_sessions ADD COLUMN distance_m real CHECK (distance_m >= 0);
ALTER TABLE capture_sessions ADD COLUMN accuracy_m real CHECK (accuracy_m >= 0);
ALTER TABLE capture_sessions ADD CHECK ((distance_m IS NULL) = (accuracy_m IS NULL));

INSERT INTO accounts (account_id) VALUES ('00000000-0000-4000-8000-000000000015');

CREATE FUNCTION locate_capture(
  p_account uuid, p_issue uuid, p_session uuid, p_latitude double precision, p_longitude double precision, p_accuracy real
) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH located AS (
    UPDATE public.capture_sessions session SET accuracy_m = p_accuracy,
      distance_m = 2 * 6371000 * asin(least(1, sqrt(
        power(sin(radians(spot.latitude - p_latitude) / 2), 2)
        + cos(radians(p_latitude)) * cos(radians(spot.latitude)) * power(sin(radians(spot.longitude - p_longitude) / 2), 2))))
    FROM public.quest_issues issue
    JOIN public.program_participations participant USING (participation_id)
    JOIN public.quest_definitions definition USING (definition_id)
    JOIN public.place_entrance_versions spot USING (place_version_id, entrance_id)
    WHERE session.capture_session_id = p_session AND session.issue_id = p_issue AND session.state = 'open'
      AND issue.issue_id = p_issue AND participant.account_id = p_account
      AND p_latitude BETWEEN -90 AND 90 AND p_longitude BETWEEN -180 AND 180 AND p_accuracy >= 0
    RETURNING 1
  ) SELECT EXISTS (SELECT 1 FROM located)
$$;

-- Approves inspected photos taken within 15 m. Everything else stays in the operator queue.
CREATE FUNCTION approve_located_evidence(p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  entry record;
  approved integer := 0;
  v_now timestamptz;
BEGIN
  FOR entry IN
    SELECT issue.issue_id, issue.participation_id, issue.state_version, submission.submission_id
    FROM public.quest_issues issue
    JOIN public.quest_submissions submission USING (issue_id)
    JOIN public.evidence_files file USING (submission_id)
    JOIN public.capture_sessions session ON session.capture_session_id = submission.capture_session_id
    WHERE issue.state = 'in_review' AND submission.status = 'pending' AND file.inspection_state = 'ready'
      AND session.distance_m <= 15 AND session.accuracy_m <= 30
      AND NOT EXISTS (
        SELECT 1 FROM public.evidence_files other
        JOIN public.quest_submissions earlier ON earlier.submission_id = other.submission_id
        JOIN public.quest_issues used ON used.issue_id = earlier.issue_id
        WHERE other.sha256 = file.sha256 AND used.program_id = issue.program_id
          AND (earlier.accepted_at, earlier.submission_id) < (submission.accepted_at, submission.submission_id)
      )
    ORDER BY submission.accepted_at LIMIT least(greatest(p_limit, 0), 100)
    FOR UPDATE OF issue, submission SKIP LOCKED
  LOOP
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
REVOKE EXECUTE ON FUNCTION locate_capture(uuid,uuid,uuid,double precision,double precision,real), approve_located_evidence(integer) FROM PUBLIC;

COMMIT;
