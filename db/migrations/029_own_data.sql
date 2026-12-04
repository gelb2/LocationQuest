BEGIN;

-- NULL means the participant has not been asked. A closed account keeps nothing that tells who played.
ALTER TABLE accounts ADD COLUMN location_agreed boolean;
ALTER TABLE accounts ADD COLUMN location_answered_at timestamptz;
ALTER TABLE accounts ADD CHECK ((location_agreed IS NULL) = (location_answered_at IS NULL));
ALTER TABLE accounts ADD COLUMN closed_at timestamptz;
-- The record that a position was used. Rows from before this column keep their distance.
ALTER TABLE capture_sessions ADD COLUMN located_at timestamptz;

-- Who opened which operator page from where. The web login can add rows and cannot read or change them.
CREATE TABLE operator_access (
  access_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts,
  page text NOT NULL CHECK (char_length(page) BETWEEN 1 AND 200),
  network text NOT NULL CHECK (char_length(network) <= 64),
  opened_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE OR REPLACE FUNCTION locate_capture(
  p_account uuid, p_issue uuid, p_session uuid, p_latitude double precision, p_longitude double precision, p_accuracy real
) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH located AS (
    UPDATE public.capture_sessions session SET accuracy_m = p_accuracy, located_at = clock_timestamp(),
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

-- Saying no also removes every distance and record of use.
CREATE FUNCTION answer_location(p_account uuid, p_agreed boolean) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  UPDATE public.accounts SET location_agreed = p_agreed, location_answered_at = clock_timestamp()
  WHERE account_id = p_account AND p_agreed IS NOT NULL;
  UPDATE public.capture_sessions session SET distance_m = NULL, accuracy_m = NULL, located_at = NULL
  FROM public.quest_issues issue JOIN public.program_participations participant USING (participation_id)
  WHERE NOT p_agreed AND participant.account_id = p_account AND session.issue_id = issue.issue_id
    AND (session.distance_m IS NOT NULL OR session.located_at IS NOT NULL)
$$;

-- The caller removes the photos first. Finished missions stay without a name, a sign-in or a distance.
CREATE FUNCTION close_account(p_account uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.accounts WHERE account_id = p_account AND closed_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_account) THEN RETURN 'operator'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.program_participations JOIN public.quest_issues USING (participation_id)
    JOIN public.quest_submissions USING (issue_id) JOIN public.evidence_files USING (submission_id)
    WHERE account_id = p_account AND inspection_state <> 'removed'
  ) THEN RETURN 'photos_left'; END IF;
  PERFORM public.answer_location(p_account, false);
  DELETE FROM public.participant_web_identities WHERE account_id = p_account;
  DELETE FROM public.account_credentials WHERE account_id = p_account;
  UPDATE public.accounts SET sns_ids = '{}', location_agreed = NULL, location_answered_at = NULL, closed_at = clock_timestamp()
    WHERE account_id = p_account;
  RETURN 'closed';
END;
$$;

-- Distances of decided photos go after 30 days, the record of use after six months and the operator log after a year.
CREATE OR REPLACE FUNCTION remove_expired_sessions(p_limit integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  DELETE FROM public.request_counts WHERE ends_at <= clock_timestamp();
  UPDATE public.capture_sessions session SET distance_m = NULL, accuracy_m = NULL
  WHERE distance_m IS NOT NULL AND located_at < statement_timestamp() - interval '30 days'
    AND NOT EXISTS (SELECT 1 FROM public.quest_submissions photo
      WHERE photo.capture_session_id = session.capture_session_id AND photo.status = 'pending');
  UPDATE public.capture_sessions SET located_at = NULL
  WHERE distance_m IS NULL AND located_at < statement_timestamp() - interval '6 months';
  DELETE FROM public.operator_access WHERE opened_at < statement_timestamp() - interval '1 year';
  WITH removed AS (
    DELETE FROM public.participant_web_sessions WHERE token_digest IN (
      SELECT token_digest FROM public.participant_web_sessions WHERE expires_at <= statement_timestamp()
      LIMIT least(greatest(p_limit, 0), 1000))
    RETURNING 1
  ) SELECT count(*)::integer FROM removed
$$;
REVOKE EXECUTE ON FUNCTION answer_location(uuid,boolean), close_account(uuid) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (29);

COMMIT;
