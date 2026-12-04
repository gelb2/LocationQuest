BEGIN;

CREATE FUNCTION quest_offer_exclusion(
  p_place_status text, p_current_version boolean, p_price_required boolean,
  p_item_active boolean, p_observed_at timestamptz, p_valid_until timestamptz, p_at timestamptz
) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE
    WHEN p_place_status IS DISTINCT FROM 'active' THEN 'place_unavailable'
    WHEN p_current_version IS DISTINCT FROM true THEN 'place_version_changed'
    WHEN NOT p_price_required THEN NULL
    WHEN p_item_active IS DISTINCT FROM true THEN 'item_unavailable'
    WHEN p_observed_at IS NULL OR p_valid_until IS NULL OR p_at IS NULL THEN 'observation_missing'
    WHEN p_observed_at > p_at THEN 'observation_future'
    WHEN p_valid_until <= p_at THEN 'observation_expired'
  END
$$;

CREATE OR REPLACE FUNCTION next_quest_offer(p_participation uuid, p_run uuid, p_now timestamptz)
RETURNS TABLE (
  definition_id uuid, quest_identity_id uuid, item_id uuid, observation_id uuid,
  action text, place_name text, entrance_label text, duration_seconds integer, offer_digest bytea
)
LANGUAGE sql STABLE AS $$
  SELECT definition.definition_id, definition.quest_identity_id, definition.item_id, definition.observation_id,
         copy.body, version.name, entrance.label, definition.duration_seconds,
         sha256(convert_to(jsonb_build_array(
           run.course_version, definition.definition_id, definition.quest_identity_id,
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
  WHERE slot.run_id = p_run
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

CREATE INDEX IF NOT EXISTS place_versions_inventory_area ON place_versions (area_code, place_version_id);

CREATE FUNCTION quest_inventory(p_area text, p_run uuid, p_account uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  WITH selected_runs AS (
    SELECT run_id, program_id FROM course_runs WHERE p_run IS NULL OR run_id = p_run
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
           canonical.action_family_id, quest_offer_exclusion(
             place.status, place.current_public_version_id = definition.place_version_id,
             definition.item_id IS NOT NULL, item.active, observation.observed_at,
             observation.valid_until, statement_timestamp()
           ) AS exclusion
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
