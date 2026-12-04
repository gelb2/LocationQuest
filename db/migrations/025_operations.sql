BEGIN;

-- Approval and the operator queue read only waiting photos. Reuse is checked against every stored photo.
CREATE INDEX quest_submissions_pending ON quest_submissions (accepted_at, submission_id) WHERE status = 'pending';
CREATE INDEX evidence_files_sha256 ON evidence_files (sha256);
DROP INDEX evidence_files_ready_sha256;
CREATE INDEX test_reward_awards_participation ON test_reward_awards (participation_id);
CREATE INDEX capture_sessions_unused ON capture_sessions (expires_at) WHERE state <> 'consumed';

-- Each migration from here on ends by recording its own number.
CREATE TABLE schema_migrations (
  version integer PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO schema_migrations (version) SELECT generate_series(1, 25);

-- Uploads a participant never submitted. The caller removes each file before it forgets the session.
CREATE FUNCTION abandoned_captures(p_limit integer) RETURNS TABLE (capture_session_id uuid, object_key uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT session.capture_session_id, session.object_key FROM public.capture_sessions session
  WHERE session.state <> 'consumed' AND session.expires_at < statement_timestamp() - interval '1 day'
  ORDER BY session.expires_at LIMIT least(greatest(p_limit, 0), 100)
$$;

CREATE FUNCTION forget_captures(p_sessions uuid[]) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_sessions uuid[];
  removed integer;
BEGIN
  SELECT array_agg(locked.capture_session_id) INTO v_sessions FROM (
    SELECT session.capture_session_id FROM public.capture_sessions session
    WHERE session.capture_session_id = ANY(p_sessions) AND session.state <> 'consumed'
      AND session.expires_at < statement_timestamp() - interval '1 day' FOR UPDATE
  ) locked;
  DELETE FROM public.capture_requests request USING public.capture_sessions session
  WHERE session.capture_session_id = ANY(v_sessions) AND (request.issue_id, request.capture_session_id) = (session.issue_id, session.capture_session_id);
  DELETE FROM public.capture_sessions WHERE capture_session_id = ANY(v_sessions);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;

CREATE FUNCTION remove_expired_sessions(p_limit integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH removed AS (
    DELETE FROM public.participant_web_sessions WHERE token_digest IN (
      SELECT token_digest FROM public.participant_web_sessions WHERE expires_at <= statement_timestamp()
      LIMIT least(greatest(p_limit, 0), 1000))
    RETURNING 1
  ) SELECT count(*)::integer FROM removed
$$;
REVOKE EXECUTE ON FUNCTION abandoned_captures(integer), forget_captures(uuid[]), remove_expired_sessions(integer) FROM PUBLIC;

COMMIT;
