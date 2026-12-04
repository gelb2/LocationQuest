BEGIN;

-- What went wrong on participant screens, counted by the day. Nothing here points to a person or a device.
CREATE TABLE screen_failures (
  day date NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date,
  kind text NOT NULL,
  screen text NOT NULL,
  browser text NOT NULL,
  version text NOT NULL,
  times integer NOT NULL,
  last_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (day, kind, screen, browser, version)
);

-- A full day still counts what it already lists.
CREATE FUNCTION count_failures(p_failures jsonb) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO public.screen_failures AS listed (kind, screen, browser, version, times)
  SELECT * FROM jsonb_to_recordset(p_failures) AS sent (kind text, screen text, browser text, version text, times integer)
  WHERE (SELECT count(*) FROM public.screen_failures today WHERE today.day = (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date) < 500
    OR EXISTS (SELECT 1 FROM public.screen_failures today WHERE today.day = (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date
      AND (today.kind, today.screen, today.browser, today.version) = (sent.kind, sent.screen, sent.browser, sent.version))
  ON CONFLICT (day, kind, screen, browser, version) DO UPDATE SET times = listed.times + excluded.times, last_at = excluded.last_at
$$;
REVOKE EXECUTE ON FUNCTION count_failures(jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION remove_expired_sessions(p_limit integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  DELETE FROM public.request_counts WHERE ends_at <= clock_timestamp();
  DELETE FROM public.screen_failures WHERE day < (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date - 30;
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

INSERT INTO schema_migrations (version) VALUES (32);

COMMIT;
