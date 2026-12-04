BEGIN;

-- The first attempt of a mission that ran out of time without a photo. A row here means the second chance is used.
CREATE TABLE quest_missed_attempts (
  issue_id uuid PRIMARY KEY REFERENCES quest_issues,
  run_id uuid NOT NULL REFERENCES course_runs,
  definition_id uuid NOT NULL REFERENCES quest_definitions,
  published_copy text NOT NULL,
  started_at timestamptz NOT NULL,
  deadline_at timestamptz NOT NULL
);

CREATE FUNCTION quest_retry_left(p_issue quest_issues, p_now timestamptz) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT p_issue.state IN ('issued', 'expired') AND p_issue.deadline_at < p_now
    AND NOT EXISTS (SELECT 1 FROM public.quest_submissions photo WHERE photo.issue_id = p_issue.issue_id)
    AND NOT EXISTS (SELECT 1 FROM public.quest_missed_attempts missed WHERE missed.issue_id = p_issue.issue_id)
$$;
REVOKE EXECUTE ON FUNCTION quest_retry_left(quest_issues,timestamptz) FROM PUBLIC;

-- Returns the next new mission, then the first missed one that can still be taken again.
-- A missed one is issued only for the offer the participant saw. Callers without an offer keep getting new missions.
DROP FUNCTION next_quest_offer(uuid,uuid,timestamptz);
CREATE FUNCTION next_quest_offer(p_participation uuid, p_run uuid, p_now timestamptz)
RETURNS TABLE (
  definition_id uuid, quest_identity_id uuid, item_id uuid, observation_id uuid,
  action text, place_name text, entrance_label text, duration_seconds integer, offer_digest bytea, missed_issue uuid
)
LANGUAGE sql STABLE AS $$
  SELECT DISTINCT ON (missed.issue_id IS NOT NULL)
         definition.definition_id, definition.quest_identity_id, definition.item_id, definition.observation_id,
         copy.body, version.name, entrance.label, definition.duration_seconds,
         sha256(convert_to((jsonb_build_array(
           run.course_version, run.distribution_version, definition.definition_id, definition.quest_identity_id,
           definition.place_version_id, version.name, definition.entrance_id, entrance.label,
           entrance.latitude, entrance.longitude, definition.copy_id, copy.body,
           definition.duration_seconds, definition.evidence_policy_version,
           definition.item_id, definition.observation_id, coalesce(observation.item_name, item.name), observation.value_krw,
           observation.unit, extract(epoch FROM observation.observed_at), extract(epoch FROM observation.valid_until)
         ) || CASE WHEN missed.issue_id IS NULL THEN '[]' ELSE jsonb_build_array(missed.issue_id) END)::text, 'UTF8')),
         missed.issue_id
  FROM course_slots slot
  JOIN course_runs run USING (run_id)
  JOIN quest_definitions definition USING (definition_id)
  JOIN places place ON place.place_id = definition.place_id
  JOIN place_versions version ON version.place_version_id = definition.place_version_id
  JOIN place_entrance_versions entrance ON entrance.place_version_id = definition.place_version_id
    AND entrance.entrance_id = definition.entrance_id
  JOIN quest_copy_variants copy ON copy.copy_id = definition.copy_id
  LEFT JOIN place_observations observation ON observation.observation_id = definition.observation_id
  LEFT JOIN place_items item ON item.item_id = definition.item_id
  LEFT JOIN quest_identity_aliases chosen_alias ON chosen_alias.alias_id = definition.quest_identity_id
  LEFT JOIN quest_issues missed ON missed.participation_id = p_participation
    AND missed.quest_identity_id = definition.quest_identity_id AND quest_retry_left(missed, p_now)
  WHERE slot.run_id = p_run AND run.paused_at IS NULL
    AND quest_offer_exclusion(place.status, place.current_public_version_id = definition.place_version_id,
      definition.item_id IS NOT NULL, item.active, observation.observed_at, observation.valid_until, p_now) IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM quest_issues issued
      LEFT JOIN quest_identity_aliases prior_alias ON prior_alias.alias_id = issued.quest_identity_id
      WHERE issued.participation_id = p_participation AND issued.issue_id IS DISTINCT FROM missed.issue_id
        AND coalesce(prior_alias.canonical_id, issued.quest_identity_id)
            = coalesce(chosen_alias.canonical_id, definition.quest_identity_id)
    )
  ORDER BY missed.issue_id IS NOT NULL, slot.position
$$;
REVOKE EXECUTE ON FUNCTION next_quest_offer(uuid,uuid,timestamptz) FROM PUBLIC;

-- The result gains a column, so the function is replaced. Roles that could call it keep that right.
SELECT set_config('lq.offer_callers', coalesce(string_agg(quote_ident(role.rolname), ', '), ''), true)
FROM pg_proc, aclexplode(proacl) granted JOIN pg_roles role ON role.oid = granted.grantee
WHERE pg_proc.oid = 'quest_offer_for_run(uuid,uuid)'::regprocedure AND granted.grantee <> proowner;
DROP FUNCTION quest_offer_for_run(uuid,uuid);
CREATE FUNCTION quest_offer_for_run(p_account uuid, p_run uuid)
RETURNS TABLE (
  issue_id uuid, action text, place_name text, entrance_label text, duration_seconds integer, offer_digest bytea, retry boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH now_at AS MATERIALIZED (SELECT statement_timestamp() AS at)
  SELECT active.issue_id, offer.action, offer.place_name, offer.entrance_label, offer.duration_seconds, offer.offer_digest,
         offer.missed_issue IS NOT NULL
  FROM program_participations participant JOIN course_runs run USING (program_id)
  CROSS JOIN now_at
  LEFT JOIN LATERAL (
    SELECT issue.issue_id FROM quest_issues issue
    WHERE issue.participation_id = participant.participation_id
      AND issue.state = 'issued' AND issue.deadline_at >= now_at.at
  ) active ON TRUE
  LEFT JOIN LATERAL next_quest_offer(participant.participation_id, p_run, now_at.at) offer
    ON active.issue_id IS NULL
  WHERE participant.account_id = p_account AND run.run_id = p_run
  ORDER BY offer.missed_issue IS NOT NULL
$$;
REVOKE EXECUTE ON FUNCTION quest_offer_for_run(uuid,uuid) FROM PUBLIC;

DO $$
DECLARE
  change record;
  definition text;
BEGIN
  IF current_setting('lq.offer_callers') <> '' THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION quest_offer_for_run(uuid,uuid) TO ' || current_setting('lq.offer_callers');
  END IF;
  FOR change IN SELECT * FROM (VALUES
    ('issue_next_quest(uuid,uuid,text,bytea)'::regprocedure,
      'SELECT * INTO v_offer FROM next_quest_offer(v_participation.participation_id, p_run, v_now);',
      'SELECT * INTO v_offer FROM next_quest_offer(v_participation.participation_id, p_run, v_now) offer
      WHERE offer.offer_digest = p_offer_digest OR (p_offer_digest IS NULL AND offer.missed_issue IS NULL);'),
    ('issue_next_quest(uuid,uuid,text,bytea)'::regprocedure, 'INSERT INTO quest_issues AS issued (', 'INSERT INTO quest_missed_attempts
      SELECT missed.issue_id, missed.run_id, missed.definition_id, missed.published_copy, missed.started_at, missed.deadline_at
      FROM quest_issues missed WHERE missed.issue_id = v_offer.missed_issue;
    INSERT INTO quest_events SELECT missed.issue_id, missed.state_version + 1, missed.state, ''issued'', p_account, v_now
      FROM quest_issues missed WHERE missed.issue_id = v_offer.missed_issue;
    INSERT INTO quest_issues AS issued ('),
    ('issue_next_quest(uuid,uuid,text,bytea)'::regprocedure, 'RETURNING issued.issue_id INTO v_receipt;', 'ON CONFLICT (participation_id, quest_identity_id) DO UPDATE SET run_id = excluded.run_id, definition_id = excluded.definition_id,
      published_copy = excluded.published_copy, started_at = excluded.started_at, deadline_at = excluded.deadline_at,
      state = ''issued'', state_version = issued.state_version + 1
      WHERE issued.issue_id = v_offer.missed_issue
    RETURNING issued.issue_id INTO v_receipt;'),
    ('quest_inventory(text,uuid,uuid)'::regprocedure, 'LEFT JOIN quest_identity_aliases alias ON alias.alias_id = issue.quest_identity_id
  ), running', 'LEFT JOIN quest_identity_aliases alias ON alias.alias_id = issue.quest_identity_id
    WHERE NOT quest_retry_left(issue, statement_timestamp())
  ), running')
  ) AS listed (target, old, new) LOOP
    definition := pg_get_functiondef(change.target);
    IF strpos(definition, change.old) = 0 THEN RAISE EXCEPTION 'Unexpected definition of %', change.target; END IF;
    EXECUTE replace(definition, change.old, change.new);
  END LOOP;
END;
$$;

INSERT INTO schema_migrations (version) VALUES (27);

COMMIT;
