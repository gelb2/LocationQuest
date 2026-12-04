BEGIN;

ALTER TABLE course_runs ADD COLUMN paused_at timestamptz;
ALTER TABLE course_runs ADD COLUMN distribution_version integer NOT NULL DEFAULT 1 CHECK (distribution_version > 0);

CREATE TABLE quest_course_drafts (
  draft_id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES programs,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  area_code text NOT NULL CHECK (char_length(area_code) BETWEEN 1 AND 80),
  missions jsonb NOT NULL CHECK (jsonb_typeof(missions) = 'array' AND jsonb_array_length(missions) <= 50),
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'archived')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  published_run_id uuid REFERENCES course_runs,
  created_by uuid NOT NULL REFERENCES accounts,
  updated_by uuid NOT NULL REFERENCES accounts,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((state = 'published') = (published_run_id IS NOT NULL))
);
CREATE INDEX quest_course_drafts_recent ON quest_course_drafts (updated_at DESC, draft_id DESC)
  WHERE state <> 'archived';
CREATE UNIQUE INDEX quest_course_drafts_published ON quest_course_drafts (published_run_id)
  WHERE published_run_id IS NOT NULL;

CREATE TABLE course_availability_audit (
  run_id uuid NOT NULL REFERENCES course_runs,
  distribution_version integer NOT NULL,
  paused boolean NOT NULL,
  actor_id uuid NOT NULL REFERENCES accounts,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 300),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (run_id, distribution_version)
);

CREATE FUNCTION lock_quest_operator(p_actor uuid, p_roles text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = ANY(p_roles)
    AND role IN ('quest_editor', 'quest_publisher') ORDER BY role FOR KEY SHARE;
  RETURN FOUND;
END;
$$;
REVOKE EXECUTE ON FUNCTION lock_quest_operator(uuid, text[]) FROM PUBLIC;

CREATE FUNCTION change_course_availability(p_actor uuid, p_run uuid, p_version integer, p_pause boolean, p_reason text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_run public.course_runs%ROWTYPE;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'quest_publisher' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_version IS NULL OR p_version < 1 OR p_pause IS NULL OR p_reason IS NULL
    OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN RETURN 'invalid'; END IF;
  SELECT * INTO v_run FROM public.course_runs WHERE run_id = p_run FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_run.distribution_version <> p_version THEN RETURN 'conflict'; END IF;
  IF (v_run.paused_at IS NOT NULL) = p_pause THEN RETURN 'unchanged'; END IF;
  UPDATE public.course_runs SET paused_at = CASE WHEN p_pause THEN clock_timestamp() END,
    distribution_version = p_version + 1 WHERE run_id = p_run;
  INSERT INTO public.course_availability_audit (run_id, distribution_version, paused, actor_id, reason)
    VALUES (p_run, p_version + 1, p_pause, p_actor, btrim(p_reason));
  RETURN 'changed';
END;
$$;
REVOKE EXECUTE ON FUNCTION change_course_availability(uuid, uuid, integer, boolean, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION next_quest_offer(p_participation uuid, p_run uuid, p_now timestamptz)
RETURNS TABLE (
  definition_id uuid, quest_identity_id uuid, item_id uuid, observation_id uuid,
  action text, place_name text, entrance_label text, duration_seconds integer, offer_digest bytea
)
LANGUAGE sql STABLE AS $$
  SELECT definition.definition_id, definition.quest_identity_id, definition.item_id, definition.observation_id,
         copy.body, version.name, entrance.label, definition.duration_seconds,
         sha256(convert_to(jsonb_build_array(
           run.course_version, run.distribution_version, definition.definition_id, definition.quest_identity_id,
           definition.place_version_id, version.name, definition.entrance_id, entrance.label,
           entrance.latitude, entrance.longitude, definition.copy_id, copy.body,
           definition.duration_seconds, definition.evidence_policy_version,
           definition.item_id, definition.observation_id, coalesce(observation.item_name, item.name), observation.value_krw,
           observation.unit, extract(epoch FROM observation.observed_at), extract(epoch FROM observation.valid_until)
         )::text, 'UTF8'))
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
  WHERE slot.run_id = p_run AND run.paused_at IS NULL
    AND quest_offer_exclusion(place.status, place.current_public_version_id = definition.place_version_id,
      definition.item_id IS NOT NULL, item.active, observation.observed_at, observation.valid_until, p_now) IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM quest_issues issued
      LEFT JOIN quest_identity_aliases prior_alias ON prior_alias.alias_id = issued.quest_identity_id
      WHERE issued.participation_id = p_participation
        AND coalesce(prior_alias.canonical_id, issued.quest_identity_id)
            = coalesce(chosen_alias.canonical_id, definition.quest_identity_id)
    )
  ORDER BY slot.position LIMIT 1
$$;

CREATE OR REPLACE FUNCTION quest_inventory(p_area text, p_run uuid, p_account uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH selected_runs AS (
    SELECT run_id, program_id, paused_at FROM course_runs WHERE p_run IS NULL OR run_id = p_run
  ), participants AS (
    SELECT run.run_id, participant.participation_id
    FROM selected_runs run
    JOIN program_participations participant USING (program_id)
    WHERE participant.account_id = p_account
  ), prior AS MATERIALIZED (
    SELECT DISTINCT participant.run_id, coalesce(alias.canonical_id, issue.quest_identity_id) AS identity
    FROM participants participant JOIN quest_issues issue USING (participation_id)
    LEFT JOIN quest_identity_aliases alias ON alias.alias_id = issue.quest_identity_id
  ), running AS (
    SELECT EXISTS (
      SELECT 1 FROM participants participant JOIN quest_issues issue USING (participation_id)
      WHERE issue.state = 'in_review' OR
        (issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at >= statement_timestamp())
    ) AS open
  ), published_places AS (
    SELECT place.place_id, place.current_public_version_id
    FROM place_versions version JOIN places place ON place.current_public_version_id = version.place_version_id
    WHERE version.area_code = p_area AND place.status = 'active'
  ), basis AS (
    SELECT slot.run_id, coalesce(alias.canonical_id, identity.quest_identity_id) AS identity,
           canonical.action_family_id, CASE WHEN run.paused_at IS NOT NULL THEN 'course_paused' ELSE quest_offer_exclusion(
             place.status, place.current_public_version_id = definition.place_version_id,
             definition.item_id IS NOT NULL, item.active, observation.observed_at,
             observation.valid_until, statement_timestamp()
           ) END AS exclusion
    FROM selected_runs run
    JOIN course_slots slot USING (run_id)
    JOIN quest_definitions definition USING (definition_id)
    JOIN place_versions version USING (place_version_id)
    JOIN places place ON place.place_id = definition.place_id
    JOIN quest_identities identity USING (quest_identity_id)
    LEFT JOIN quest_identity_aliases alias ON alias.alias_id = identity.quest_identity_id
    JOIN quest_identities canonical ON canonical.quest_identity_id = coalesce(alias.canonical_id, identity.quest_identity_id)
    LEFT JOIN place_observations observation ON observation.observation_id = definition.observation_id
    LEFT JOIN place_items item ON item.item_id = definition.item_id
    WHERE version.area_code = p_area
  ), candidates AS MATERIALIZED (
    SELECT basis.*, coalesce(exclusion, CASE WHEN prior.identity IS NOT NULL THEN 'already_issued' END) AS participant_exclusion
    FROM basis LEFT JOIN prior ON prior.run_id = basis.run_id AND prior.identity = basis.identity
  ), exclusions AS (
    SELECT participant_exclusion AS reason, count(*) AS slots
    FROM candidates WHERE participant_exclusion IS NOT NULL GROUP BY participant_exclusion
  ), counts AS (
    SELECT count(*) AS slots, count(DISTINCT run_id) AS runs_in_area,
           count(DISTINCT action_family_id) AS action_families, count(DISTINCT identity) AS unique_missions,
           count(DISTINCT identity) FILTER (WHERE exclusion IS NULL) AS valid_missions,
           count(DISTINCT identity) FILTER (WHERE participant_exclusion IS NULL) AS remaining
    FROM candidates
  )
  SELECT jsonb_build_object(
    'area', p_area, 'observedAt', statement_timestamp(), 'runExists', p_run IS NULL OR EXISTS (SELECT 1 FROM selected_runs),
    'publishedPlaces', (SELECT count(*) FROM published_places),
    'verifiedEntrances', (SELECT count(*) FROM published_places place JOIN place_entrance_versions entrance
      ON entrance.place_version_id = place.current_public_version_id),
    'runsInArea', runs_in_area, 'registeredSlots', slots, 'actionFamilies', action_families,
    'distinctMissions', unique_missions, 'validMissionsNow', valid_missions,
    'participant', CASE
      WHEN p_account IS NULL THEN NULL
      WHEN NOT EXISTS (SELECT 1 FROM participants) THEN jsonb_build_object('status', 'not_enrolled', 'remaining', 0)
      ELSE jsonb_build_object('status', CASE WHEN running.open THEN 'active_quest' ELSE 'ready' END, 'remaining', remaining)
    END,
    'excludedSlots', coalesce((SELECT jsonb_object_agg(reason, exclusions.slots) FROM exclusions), '{}'::jsonb)
  )
  FROM counts CROSS JOIN running
$$;

COMMIT;
