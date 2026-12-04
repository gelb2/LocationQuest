BEGIN;

-- A hold keeps a photo out of automatic approval. An operator still decides.
ALTER TABLE quest_submissions ADD COLUMN hold text CHECK (hold IN ('blank', 'reused', 'too_fast', 'exact_point'));

-- Travel is measured from opening the previous camera, so a slow upload never shortens it.
CREATE FUNCTION photo_hold(p_submission uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH located AS MATERIALIZED (
    SELECT photo.submission_id, photo.accepted_at, photo.issue_id, session.created_at, session.distance_m, spot.latitude, spot.longitude
    FROM public.quest_submissions target
    JOIN public.quest_issues own ON own.issue_id = target.issue_id
    JOIN public.program_participations owner ON owner.participation_id = own.participation_id
    JOIN public.program_participations participant ON participant.account_id = owner.account_id
    JOIN public.quest_issues issue ON issue.participation_id = participant.participation_id
    JOIN public.quest_definitions definition ON definition.definition_id = issue.definition_id
    JOIN public.place_entrance_versions spot ON (spot.place_version_id, spot.entrance_id) = (definition.place_version_id, definition.entrance_id)
    JOIN public.quest_submissions photo ON photo.issue_id = issue.issue_id
    JOIN public.capture_sessions session ON session.capture_session_id = photo.capture_session_id
    WHERE target.submission_id = p_submission AND session.distance_m <= 15
      AND (photo.accepted_at, photo.submission_id) <= (target.accepted_at, target.submission_id)
    ORDER BY photo.accepted_at DESC, photo.submission_id DESC LIMIT 50
  ), here AS (SELECT * FROM located WHERE submission_id = p_submission
  ), travel AS (
    SELECT extract(epoch FROM here.accepted_at - before.created_at) AS seconds,
      111195 * sqrt(power(here.latitude - before.latitude, 2)
        + power((here.longitude - before.longitude) * cos(radians(here.latitude)), 2)) AS meters
    FROM here, located before WHERE before.issue_id <> here.issue_id
    ORDER BY before.accepted_at DESC, before.submission_id DESC LIMIT 1
  )
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.evidence_files file
      JOIN public.evidence_files other ON other.sha256 = file.sha256 AND other.submission_id <> file.submission_id
      JOIN public.quest_submissions mine ON mine.submission_id = file.submission_id
      JOIN public.quest_submissions earlier ON earlier.submission_id = other.submission_id
      WHERE file.submission_id = p_submission
        AND (earlier.accepted_at, earlier.submission_id) < (mine.accepted_at, mine.submission_id)
    ) THEN 'reused'
    -- 36 km/h for the first kilometre, then 288 km/h.
    WHEN EXISTS (SELECT 1 FROM travel WHERE seconds < least(meters / 10, 100 + meters / 80)) THEN 'too_fast'
    -- A receiver does not land within 10 cm of the published point twice.
    WHEN EXISTS (SELECT 1 FROM here WHERE distance_m < 0.1) AND (SELECT count(*) FROM located WHERE distance_m < 0.1) > 1 THEN 'exact_point'
  END
$$;

CREATE FUNCTION hold_blank_photo(p_job uuid, p_token uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  UPDATE public.quest_submissions photo SET hold = 'blank' FROM public.evidence_jobs job
  WHERE job.job_id = p_job AND job.lease_token = p_token AND job.state = 'leased' AND photo.submission_id = job.submission_id
$$;

CREATE OR REPLACE FUNCTION approve_located_evidence(p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  entry record;
  approved integer := 0;
  v_hold text;
  v_now timestamptz;
BEGIN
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

-- Counts are short-lived, so they are not written to the recovery log.
CREATE UNLOGGED TABLE request_counts (
  bucket bytea PRIMARY KEY CHECK (octet_length(bucket) = 32),
  ends_at timestamptz NOT NULL,
  used integer NOT NULL
);

CREATE FUNCTION count_request(p_bucket bytea, p_seconds integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO public.request_counts AS counted VALUES (p_bucket, clock_timestamp() + make_interval(secs => p_seconds), 1)
  ON CONFLICT (bucket) DO UPDATE SET
    used = CASE WHEN counted.ends_at <= clock_timestamp() THEN 1 ELSE counted.used + 1 END,
    ends_at = CASE WHEN counted.ends_at <= clock_timestamp() THEN excluded.ends_at ELSE counted.ends_at END
  RETURNING used
$$;

CREATE OR REPLACE FUNCTION remove_expired_sessions(p_limit integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  DELETE FROM public.request_counts WHERE ends_at <= clock_timestamp();
  WITH removed AS (
    DELETE FROM public.participant_web_sessions WHERE token_digest IN (
      SELECT token_digest FROM public.participant_web_sessions WHERE expires_at <= statement_timestamp()
      LIMIT least(greatest(p_limit, 0), 1000))
    RETURNING 1
  ) SELECT count(*)::integer FROM removed
$$;
REVOKE EXECUTE ON FUNCTION photo_hold(uuid), hold_blank_photo(uuid,uuid), count_request(bytea,integer) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (26);

COMMIT;
