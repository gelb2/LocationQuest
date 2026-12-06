-- A new file of a source dataset can drop or change the record a place feature was read from. A place administrator puts such features
-- back to waiting for a field check with one reason; each keeps the snapshot, what changed, its status before and who and when. The
-- audit list shows these under the place feature kind. Adds a table and a function and replaces the audit list with the same
-- arguments; no existing row changes. Rules: SOURCE-PIPELINE-CANON.md#새-판본이-바꾼-장소-특징

CREATE TABLE place_feature_rechecks (
  recheck_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_id uuid NOT NULL REFERENCES place_features,
  snapshot_id uuid NOT NULL REFERENCES source_snapshots,
  change text NOT NULL CHECK (char_length(change) BETWEEN 1 AND 200),
  previous_status text NOT NULL CHECK (previous_status IN ('unverified', 'location_matched', 'second_source', 'field_check')),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  decided_by uuid NOT NULL REFERENCES accounts,
  decided_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (feature_id, snapshot_id)
);
CREATE INDEX place_feature_rechecks_by_time ON place_feature_rechecks (decided_at DESC);

-- Up to 50 features at once, locked in ID order. A feature gone, changed since the operator looked (revision) or decided on site as
-- different or absent stops the whole request. A feature already put back with this snapshot is left as it is, so a request sent again
-- gives the same answer. The caller passes what the snapshot changed for each, as the snapshot screen worked it out.
CREATE FUNCTION recheck_source_features(p_actor uuid, p_snapshot uuid, p_features uuid[], p_revisions integer[], p_changes text[], p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_reason text := btrim(coalesce(p_reason, ''));
  v_stale uuid[];
  v_result jsonb := '[]';
  entry record;
BEGIN
  PERFORM 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'place_admin' FOR KEY SHARE;
  IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'forbidden'); END IF;
  IF coalesce(cardinality(p_features) NOT BETWEEN 1 AND 50 OR cardinality(p_revisions) <> cardinality(p_features)
     OR cardinality(p_changes) <> cardinality(p_features) OR char_length(v_reason) NOT BETWEEN 1 AND 500
     OR array_position(p_features, NULL) IS NOT NULL OR array_position(p_revisions, NULL) IS NOT NULL
     OR (SELECT count(DISTINCT chosen) FROM unnest(p_features) chosen) <> cardinality(p_features)
     OR EXISTS (SELECT 1 FROM unnest(p_changes) change WHERE change IS NULL OR char_length(change) NOT BETWEEN 1 AND 200), true) THEN
    RETURN jsonb_build_object('outcome', 'invalid');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.source_snapshots WHERE snapshot_id = p_snapshot) THEN RETURN jsonb_build_object('outcome', 'not_found'); END IF;
  PERFORM 1 FROM public.place_features WHERE feature_id = ANY (p_features) ORDER BY feature_id FOR UPDATE;
  SELECT array_agg(chosen.feature ORDER BY chosen.feature) INTO v_stale
  FROM unnest(p_features, p_revisions) AS chosen (feature, revision)
  LEFT JOIN public.place_features f ON f.feature_id = chosen.feature
  WHERE NOT EXISTS (SELECT 1 FROM public.place_feature_rechecks r WHERE r.feature_id = chosen.feature AND r.snapshot_id = p_snapshot)
    AND (f.feature_id IS NULL OR f.revision <> chosen.revision OR f.status IN ('mismatch', 'absent'));
  IF v_stale IS NOT NULL THEN RETURN jsonb_build_object('outcome', 'stale_feature', 'features', to_jsonb(v_stale)); END IF;
  FOR entry IN
    SELECT chosen.feature, chosen.change, f.status,
      EXISTS (SELECT 1 FROM public.place_feature_rechecks r WHERE r.feature_id = chosen.feature AND r.snapshot_id = p_snapshot) AS marked
    FROM unnest(p_features, p_changes) AS chosen (feature, change) JOIN public.place_features f ON f.feature_id = chosen.feature
    ORDER BY chosen.feature
  LOOP
    IF entry.marked THEN
      v_result := v_result || jsonb_build_object('featureId', entry.feature, 'outcome', 'unchanged');
      CONTINUE;
    END IF;
    INSERT INTO public.place_feature_rechecks (feature_id, snapshot_id, change, previous_status, reason, decided_by)
    VALUES (entry.feature, p_snapshot, entry.change, entry.status, v_reason, p_actor);
    UPDATE public.place_features SET status = 'unverified', checked_by = NULL, checked_at = NULL, check_note = NULL, revision = revision + 1
    WHERE feature_id = entry.feature;
    v_result := v_result || jsonb_build_object('featureId', entry.feature, 'outcome', 'reset');
  END LOOP;
  RETURN jsonb_build_object('outcome', 'done', 'features', v_result);
END;
$$;
REVOKE EXECUTE ON FUNCTION recheck_source_features(uuid, uuid, uuid[], integer[], text[], text) FROM PUBLIC;

-- The audit list of 052 with the features put back to waiting (kind feature, detail `recheck <status before>`, what changed and why).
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
    (SELECT r.decided_at, 'recheck:' || r.recheck_id, 'feature', r.decided_by, coalesce(v.name, f.place_id::text) || ' · ' || f.value,
       f.place_id::text, 'recheck ' || r.previous_status, NULL, r.change || ' · ' || r.reason, NULL
     FROM public.place_feature_rechecks r JOIN public.place_features f USING (feature_id) JOIN public.places p ON p.place_id = f.place_id
     LEFT JOIN public.place_versions v ON v.place_version_id = p.current_public_version_id
     WHERE p_kind IN ('all', 'feature') AND (p_who IS NULL OR r.decided_by = p_who)
       AND r.decided_at >= v_from AND r.decided_at < v_until AND coalesce(v.name, f.place_id::text) || ' · ' || f.value ILIKE v_like
       AND (r.decided_at, 'recheck:' || r.recheck_id) < (v_at, v_key)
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

INSERT INTO schema_migrations (version) VALUES (54);
