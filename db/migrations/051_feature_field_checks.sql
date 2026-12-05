-- A place administrator checks a feature on site with a photo taken within 15 m of the place's photo point and one of three outcomes:
-- the feature is there (field check), the place shows another value (mismatch, with the value seen) or it is not there (absent).
-- Each check keeps who, when, the photo's SHA-256 and storage key and the distance, never the coordinates. A mismatched or absent
-- feature opens no mission and stays as a source difference. Adds a table, two statuses and functions; no existing row changes.
-- Rules: SOURCE-PIPELINE-CANON.md#현장-확인

ALTER TABLE place_features DROP CONSTRAINT place_features_status_check;
ALTER TABLE place_features ADD CONSTRAINT place_features_status_check
  CHECK (status IN ('unverified', 'location_matched', 'second_source', 'field_check', 'mismatch', 'absent'));
-- A field check may come with a note; a mismatch or an absence always says why.
ALTER TABLE place_features DROP CONSTRAINT place_features_check;
ALTER TABLE place_features ADD CONSTRAINT place_features_check CHECK (
  (status IN ('field_check', 'mismatch', 'absent')) = (checked_at IS NOT NULL) AND (checked_by IS NULL) = (checked_at IS NULL)
  AND (check_note IS NULL OR checked_at IS NOT NULL) AND (status NOT IN ('mismatch', 'absent') OR check_note IS NOT NULL));

CREATE TABLE place_feature_checks (
  check_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_id uuid NOT NULL REFERENCES place_features,
  outcome text NOT NULL CHECK (outcome IN ('confirmed', 'mismatch', 'absent')),
  note text CHECK (char_length(note) BETWEEN 1 AND 500),
  seen text CHECK (char_length(seen) BETWEEN 1 AND 60),
  place_version_id uuid NOT NULL,
  entrance_id uuid NOT NULL,
  distance_m real NOT NULL CHECK (distance_m BETWEEN 0 AND 15),
  accuracy_m real NOT NULL CHECK (accuracy_m BETWEEN 0 AND 30),
  photo_key uuid NOT NULL UNIQUE,
  photo_sha256 bytea NOT NULL CHECK (octet_length(photo_sha256) = 32),
  photo_bytes integer NOT NULL CHECK (photo_bytes BETWEEN 1 AND 4194304),
  preview_version text NOT NULL CHECK (preview_version ~ '^[0-9a-f]{64}$'),
  checked_by uuid NOT NULL REFERENCES accounts,
  checked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (place_version_id, entrance_id) REFERENCES place_entrance_versions,
  CHECK (outcome = 'confirmed' OR note IS NOT NULL),
  CHECK ((outcome = 'mismatch') = (seen IS NOT NULL))
);
CREATE INDEX place_feature_checks_feature ON place_feature_checks (feature_id, checked_at DESC);
CREATE INDEX place_feature_checks_by_time ON place_feature_checks (checked_at DESC);

-- The reviewed entrance of the place's public version nearest to where the phone stood, by the same distance as a participant's photo.
CREATE FUNCTION place_shot_distance(p_place uuid, p_latitude double precision, p_longitude double precision)
RETURNS TABLE (place_version_id uuid, entrance_id uuid, distance_m double precision)
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT spot.place_version_id, spot.entrance_id, 2 * 6371000 * asin(least(1, sqrt(
      power(sin(radians(spot.latitude - p_latitude) / 2), 2)
      + cos(radians(p_latitude)) * cos(radians(spot.latitude)) * power(sin(radians(spot.longitude - p_longitude) / 2), 2))))
  FROM public.places place JOIN public.place_entrance_versions spot ON spot.place_version_id = place.current_public_version_id
  WHERE place.place_id = p_place AND spot.verified_at <= clock_timestamp()
  ORDER BY 3, spot.entrance_id LIMIT 1
$$;

-- Records one check of a feature waiting for it. The photo is already stored under p_photo; the caller removes it when the outcome is
-- not one of the three results. A decided feature is not checked again: a mismatch or an absence keeps it out of missions for good.
CREATE FUNCTION record_feature_check(
  p_actor uuid, p_place uuid, p_feature uuid, p_revision integer, p_outcome text, p_note text, p_seen text,
  p_photo uuid, p_sha256 bytea, p_bytes integer, p_preview text,
  p_latitude double precision, p_longitude double precision, p_accuracy real
) RETURNS TABLE (outcome text, check_id uuid, distance_m real)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_feature public.place_features%ROWTYPE;
  v_spot record;
  v_check uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_seen text := nullif(btrim(coalesce(p_seen, '')), '');
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::uuid, NULL::real; RETURN; END IF;
  IF coalesce(p_revision IS NULL OR p_outcome NOT IN ('confirmed', 'mismatch', 'absent')
     OR (v_note IS NOT NULL AND char_length(v_note) > 500) OR (p_outcome <> 'confirmed' AND v_note IS NULL)
     OR (v_seen IS NOT NULL AND char_length(v_seen) > 60) OR ((p_outcome = 'mismatch') <> (v_seen IS NOT NULL))
     OR p_photo IS NULL OR octet_length(p_sha256) IS DISTINCT FROM 32 OR p_bytes NOT BETWEEN 1 AND 4194304
     OR p_preview IS NULL OR p_preview !~ '^[0-9a-f]{64}$'
     OR p_latitude NOT BETWEEN -90 AND 90 OR p_longitude NOT BETWEEN -180 AND 180 OR NOT p_accuracy >= 0, true) THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::real; RETURN;
  END IF;
  SELECT * INTO v_feature FROM public.place_features WHERE feature_id = p_feature AND place_id = p_place FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::real; RETURN; END IF;
  IF v_feature.revision <> p_revision THEN RETURN QUERY SELECT 'conflict'::text, NULL::uuid, NULL::real; RETURN; END IF;
  IF v_feature.status IN ('field_check', 'mismatch', 'absent') THEN RETURN QUERY SELECT 'decided'::text, NULL::uuid, NULL::real; RETURN; END IF;
  SELECT * INTO v_spot FROM public.place_shot_distance(p_place, p_latitude, p_longitude);
  IF NOT FOUND THEN RETURN QUERY SELECT 'no_shot_point'::text, NULL::uuid, NULL::real; RETURN; END IF;
  IF p_accuracy > 30 THEN RETURN QUERY SELECT 'inaccurate'::text, NULL::uuid, v_spot.distance_m::real; RETURN; END IF;
  IF v_spot.distance_m > 15 THEN RETURN QUERY SELECT 'too_far'::text, NULL::uuid, v_spot.distance_m::real; RETURN; END IF;
  INSERT INTO public.place_feature_checks (feature_id, outcome, note, seen, place_version_id, entrance_id, distance_m, accuracy_m,
    photo_key, photo_sha256, photo_bytes, preview_version, checked_by)
  VALUES (p_feature, p_outcome, v_note, v_seen, v_spot.place_version_id, v_spot.entrance_id, v_spot.distance_m, p_accuracy,
    p_photo, p_sha256, p_bytes, p_preview, p_actor)
  RETURNING place_feature_checks.check_id INTO v_check;
  UPDATE public.place_features SET status = CASE p_outcome WHEN 'confirmed' THEN 'field_check' ELSE p_outcome END,
    checked_by = p_actor, checked_at = clock_timestamp(),
    check_note = v_note,
    revision = revision + 1
  WHERE feature_id = p_feature;
  RETURN QUERY SELECT p_outcome, v_check, v_spot.distance_m::real;
END;
$$;

-- A feature seen on site that no file listed, with the same photo and distance rules. It starts checked.
CREATE FUNCTION add_feature_on_site(
  p_actor uuid, p_place uuid, p_kind text, p_value text, p_note text,
  p_photo uuid, p_sha256 bytea, p_bytes integer, p_preview text,
  p_latitude double precision, p_longitude double precision, p_accuracy real
) RETURNS TABLE (outcome text, feature_id uuid, distance_m real)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_value text := btrim(coalesce(p_value, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_spot record;
  v_feature uuid;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'forbidden'::text, NULL::uuid, NULL::real; RETURN; END IF;
  IF coalesce(p_kind NOT IN ('facility', 'stream', 'stop_number') OR char_length(v_value) NOT BETWEEN 1 AND 60
     OR (v_note IS NOT NULL AND char_length(v_note) > 500)
     OR p_photo IS NULL OR octet_length(p_sha256) IS DISTINCT FROM 32 OR p_bytes NOT BETWEEN 1 AND 4194304
     OR p_preview IS NULL OR p_preview !~ '^[0-9a-f]{64}$'
     OR p_latitude NOT BETWEEN -90 AND 90 OR p_longitude NOT BETWEEN -180 AND 180 OR NOT p_accuracy >= 0, true) THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::real; RETURN;
  END IF;
  PERFORM 1 FROM public.places WHERE place_id = p_place AND status IN ('active', 'paused') FOR KEY SHARE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::real; RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.place_features f WHERE f.place_id = p_place AND f.kind = p_kind AND f.value = v_value) THEN
    RETURN QUERY SELECT 'exists'::text, NULL::uuid, NULL::real; RETURN;
  END IF;
  SELECT * INTO v_spot FROM public.place_shot_distance(p_place, p_latitude, p_longitude);
  IF NOT FOUND THEN RETURN QUERY SELECT 'no_shot_point'::text, NULL::uuid, NULL::real; RETURN; END IF;
  IF p_accuracy > 30 THEN RETURN QUERY SELECT 'inaccurate'::text, NULL::uuid, v_spot.distance_m::real; RETURN; END IF;
  IF v_spot.distance_m > 15 THEN RETURN QUERY SELECT 'too_far'::text, NULL::uuid, v_spot.distance_m::real; RETURN; END IF;
  INSERT INTO public.place_features (place_id, kind, value, source, status, checked_by, checked_at, check_note, created_by)
  VALUES (p_place, p_kind, v_value, '현장 확인', 'field_check', p_actor, clock_timestamp(), v_note, p_actor)
  ON CONFLICT (place_id, kind, value) DO NOTHING
  RETURNING place_features.feature_id INTO v_feature;
  IF v_feature IS NULL THEN RETURN QUERY SELECT 'exists'::text, NULL::uuid, NULL::real; RETURN; END IF;
  INSERT INTO public.place_feature_checks (feature_id, outcome, note, place_version_id, entrance_id, distance_m, accuracy_m,
    photo_key, photo_sha256, photo_bytes, preview_version, checked_by)
  VALUES (v_feature, 'confirmed', v_note, v_spot.place_version_id, v_spot.entrance_id, v_spot.distance_m, p_accuracy,
    p_photo, p_sha256, p_bytes, p_preview, p_actor);
  RETURN QUERY SELECT 'added'::text, v_feature, v_spot.distance_m::real;
END;
$$;

-- The places of an open course in course order, for a place administrator's list of field checks. The web login reads no slot positions.
CREATE FUNCTION course_check_places(p_actor uuid, p_run uuid) RETURNS TABLE (place_id uuid, slot_position integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT definition.place_id, min(slot.position)::integer
  FROM public.course_runs course JOIN public.course_slots slot USING (run_id) JOIN public.quest_definitions definition USING (definition_id)
  WHERE course.run_id = p_run AND course.paused_at IS NULL
    AND EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin')
  GROUP BY definition.place_id
$$;

-- The note-only check of 047 stays for code deployed before this file, but it no longer turns a mismatched or absent feature into a
-- field check.
CREATE OR REPLACE FUNCTION check_place_feature(p_actor uuid, p_feature uuid, p_revision integer, p_note text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_feature public.place_features%ROWTYPE;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;
  IF p_note IS NULL OR char_length(btrim(p_note)) NOT BETWEEN 1 AND 500 OR p_revision IS NULL THEN RETURN 'invalid'; END IF;
  SELECT * INTO v_feature FROM public.place_features WHERE feature_id = p_feature FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_feature.revision <> p_revision THEN RETURN 'conflict'; END IF;
  IF v_feature.status IN ('field_check', 'mismatch', 'absent') THEN RETURN 'unchanged'; END IF;
  UPDATE public.place_features SET status = 'field_check', checked_by = p_actor, checked_at = clock_timestamp(), check_note = btrim(p_note),
    revision = revision + 1 WHERE feature_id = p_feature;
  RETURN 'checked';
END;
$$;

REVOKE EXECUTE ON FUNCTION place_shot_distance(uuid, double precision, double precision), course_check_places(uuid, uuid),
  record_feature_check(uuid, uuid, uuid, integer, text, text, text, uuid, bytea, integer, text, double precision, double precision, real),
  add_feature_on_site(uuid, uuid, text, text, text, uuid, bytea, integer, text, double precision, double precision, real) FROM PUBLIC;

-- The audit list of 040 with field checks of place features (kind feature: outcome and photo SHA-256, the value seen and why).
-- Newest first by (occurred_at, row_key). A page continues below the last row of the previous one. Only a super administrator
-- gets rows; the web login still cannot read operator_access or operator_auth_failures. Automatic photo approvals are not listed.
CREATE OR REPLACE FUNCTION list_operator_audit(
  p_actor uuid, p_kind text, p_who uuid, p_target text, p_from timestamptz, p_until timestamptz,
  p_before_at timestamptz, p_before_key text, p_limit integer
) RETURNS TABLE (occurred_at timestamptz, row_key text, kind text, actor_id uuid, actor_name text, subject text,
  target_id text, detail text, flag boolean, reason text, network text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_from timestamptz := coalesce(p_from, '-infinity');
  v_until timestamptz := coalesce(p_until, 'infinity');
  v_at timestamptz := coalesce(p_before_at, 'infinity');
  v_key text := coalesce(p_before_key, '');
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 201);
  v_like text := '%' || replace(replace(replace(coalesce(p_target, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin') THEN RETURN; END IF;
  RETURN QUERY
  WITH events AS (
    (SELECT a.occurred_at AS at, 'role:' || a.audit_id AS key, 'role'::text AS kind, a.actor_id AS actor,
       coalesce(t.nickname, a.account_id::text) AS subject, a.account_id::text AS target, a.role AS detail, a.granted AS flag,
       a.reason, NULL::text AS network
     FROM public.operator_role_audit a LEFT JOIN public.account_credentials t ON t.account_id = a.account_id
     WHERE p_kind IN ('all', 'role') AND (p_who IS NULL OR p_who IN (a.actor_id, a.account_id))
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND coalesce(t.nickname, a.account_id::text) ILIKE v_like
       AND (a.occurred_at, 'role:' || a.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT a.occurred_at, 'enrollment:' || a.audit_id, 'enrollment', a.actor_id, coalesce(t.nickname, a.account_id::text),
       a.account_id::text, NULL, a.removed, a.reason, NULL
     FROM public.operator_enrollment_audit a LEFT JOIN public.account_credentials t ON t.account_id = a.account_id
     WHERE p_kind IN ('all', 'enrollment') AND (p_who IS NULL OR p_who IN (a.actor_id, a.account_id))
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND coalesce(t.nickname, a.account_id::text) ILIKE v_like
       AND (a.occurred_at, 'enrollment:' || a.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT a.changed_at, 'place:' || a.audit_id, 'place', a.actor_id, coalesce(v.name, a.place_id::text), a.place_id::text,
       NULL, a.paused, a.reason, NULL
     FROM public.place_availability_audit a JOIN public.places p USING (place_id)
     LEFT JOIN public.place_versions v ON v.place_version_id = p.current_public_version_id
     WHERE p_kind IN ('all', 'place') AND (p_who IS NULL OR a.actor_id = p_who)
       AND a.changed_at >= v_from AND a.changed_at < v_until AND coalesce(v.name, a.place_id::text) ILIKE v_like
       AND (a.changed_at, 'place:' || a.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT a.occurred_at, 'course:' || a.run_id || ':' || a.distribution_version, 'course', a.actor_id,
       coalesce(d.title, g.name), d.draft_id::text, NULL, a.paused, a.reason, NULL
     FROM public.course_availability_audit a JOIN public.course_runs r USING (run_id) JOIN public.programs g USING (program_id)
     LEFT JOIN public.quest_course_drafts d ON d.published_run_id = a.run_id
     WHERE p_kind IN ('all', 'course') AND (p_who IS NULL OR a.actor_id = p_who)
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND coalesce(d.title, g.name) ILIKE v_like
       AND (a.occurred_at, 'course:' || a.run_id || ':' || a.distribution_version) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT d.updated_at, d.state || ':' || d.draft_id, CASE d.state WHEN 'published' THEN 'publish' ELSE 'archive' END, d.updated_by,
       d.title, d.draft_id::text, NULL, NULL, NULL, NULL
     FROM public.quest_course_drafts d
     WHERE d.state IN ('published', 'archived') AND p_kind IN ('all', CASE d.state WHEN 'published' THEN 'publish' ELSE 'archive' END)
       AND (p_who IS NULL OR d.updated_by = p_who) AND d.updated_at >= v_from AND d.updated_at < v_until AND d.title ILIKE v_like
       AND (d.updated_at, d.state || ':' || d.draft_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT q.reviewed_at, 'photo:' || q.review_id, 'photo', q.reviewer_id, v.name, q.submission_id::text, q.decision, NULL, q.reason, NULL
     FROM public.quest_reviews q JOIN public.quest_issues i USING (issue_id) JOIN public.quest_definitions f USING (definition_id)
     JOIN public.place_versions v ON v.place_version_id = f.place_version_id
     WHERE p_kind IN ('all', 'photo') AND q.reviewer_id <> '00000000-0000-4000-8000-000000000015'
       AND (p_who IS NULL OR q.reviewer_id = p_who) AND q.reviewed_at >= v_from AND q.reviewed_at < v_until AND v.name ILIKE v_like
       AND (q.reviewed_at, 'photo:' || q.review_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT s.reviewed_at, 'report:' || s.submission_id, 'report', s.reviewed_by,
       coalesce(s.proposal #>> '{details,name}', v.name, '장소 제보'), s.submission_id::text, s.state, NULL, s.reason, NULL
     FROM public.place_submissions s LEFT JOIN public.places p ON p.place_id = s.place_id
     LEFT JOIN public.place_versions v ON v.place_version_id = p.current_public_version_id
     WHERE p_kind IN ('all', 'report') AND s.reviewed_at IS NOT NULL AND s.request_key NOT LIKE 'source.%'
       AND (p_who IS NULL OR s.reviewed_by = p_who) AND s.reviewed_at >= v_from AND s.reviewed_at < v_until
       AND coalesce(s.proposal #>> '{details,name}', v.name, '장소 제보') ILIKE v_like
       AND (s.reviewed_at, 'report:' || s.submission_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT c.decided_at, 'candidate:' || c.candidate_id, 'candidate', c.decided_by, c.name, c.candidate_id::text, c.state, NULL, c.reason, NULL
     FROM public.place_candidates c
     WHERE p_kind IN ('all', 'candidate') AND c.decided_at IS NOT NULL
       AND (p_who IS NULL OR c.decided_by = p_who) AND c.decided_at >= v_from AND c.decided_at < v_until AND c.name ILIKE v_like
       AND (c.decided_at, 'candidate:' || c.candidate_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT c.checked_at, 'feature:' || c.check_id, 'feature', c.checked_by, coalesce(v.name, f.place_id::text) || ' · ' || f.value,
       f.place_id::text, c.outcome || ' ' || encode(c.photo_sha256, 'hex'), NULL, coalesce(c.seen || ' · ' || c.note, c.note), NULL
     FROM public.place_feature_checks c JOIN public.place_features f USING (feature_id) JOIN public.places p ON p.place_id = f.place_id
     LEFT JOIN public.place_versions v ON v.place_version_id = p.current_public_version_id
     WHERE p_kind IN ('all', 'feature') AND (p_who IS NULL OR c.checked_by = p_who)
       AND c.checked_at >= v_from AND c.checked_at < v_until AND coalesce(v.name, f.place_id::text) || ' · ' || f.value ILIKE v_like
       AND (c.checked_at, 'feature:' || c.check_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT o.opened_at, 'access:' || o.access_id, 'access', o.account_id, o.page, NULL, NULL, NULL, NULL, o.network
     FROM public.operator_access o
     WHERE p_kind IN ('all', 'access') AND (p_who IS NULL OR o.account_id = p_who)
       AND o.opened_at >= greatest(v_from, statement_timestamp() - interval '1 year') AND o.opened_at < v_until AND o.page ILIKE v_like
       AND (o.opened_at, 'access:' || o.access_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT x.occurred_at, 'failure:' || x.failure_id, 'failure', x.account_id, coalesce(t.nickname, x.account_id::text),
       x.account_id::text, x.kind, NULL, NULL, encode(substring(x.network FROM 1 FOR 4), 'hex')
     FROM public.operator_auth_failures x LEFT JOIN public.account_credentials t ON t.account_id = x.account_id
     WHERE p_kind IN ('all', 'failure') AND (p_who IS NULL OR x.account_id = p_who)
       AND x.occurred_at >= v_from AND x.occurred_at < v_until AND coalesce(t.nickname, x.account_id::text) ILIKE v_like
       AND (x.occurred_at, 'failure:' || x.failure_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
  )
  SELECT e.at, e.key, e.kind, e.actor, n.nickname, e.subject, e.target, e.detail, e.flag, e.reason, e.network
  FROM events e LEFT JOIN public.account_credentials n ON n.account_id = e.actor
  ORDER BY e.at DESC, e.key DESC LIMIT v_limit;
END;
$$;

INSERT INTO schema_migrations (version) VALUES (51);
