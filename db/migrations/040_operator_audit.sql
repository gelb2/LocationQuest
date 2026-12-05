-- 최고관리자가 권한·인증 앱·장소·코스·판정 변경, 운영 화면 접속, 운영 로그인 실패를 한 화면에서 읽는다.
-- 로그인 실패 표 하나와 읽기 함수, 색인, 시도 횟수를 넘겼는지 알려 주는 함수를 더한다. 기존 행은 바꾸지 않는다. 정본: OPERATOR-SECURITY-CANON.md#변경접속-기록

-- Failed operator sign-ins: the password of an account with an operator role, its authenticator code or enrollment code,
-- and tries over the limit. The network is a keyed hash. Kept for a year like operator_access.
CREATE TABLE operator_auth_failures (
  failure_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts,
  kind text NOT NULL CHECK (kind IN ('password', 'code', 'enrollment', 'limited')),
  network bytea CHECK (octet_length(network) = 32),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX operator_auth_failures_by_time ON operator_auth_failures (occurred_at DESC);

CREATE INDEX operator_access_by_time ON operator_access (opened_at DESC);
CREATE INDEX operator_access_by_account ON operator_access (account_id, opened_at DESC);
CREATE INDEX quest_reviews_by_time ON quest_reviews (reviewed_at DESC);

-- begin_operator_code returns one row even when the five tries in five minutes are used up, so a first enrollment, which has
-- no sealed secret yet, could not tell. This form returns no row then.
CREATE FUNCTION begin_operator_attempt(p_account uuid) RETURNS TABLE (sealed text)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  UPDATE public.account_credentials SET
    totp_attempts = CASE WHEN totp_window < clock_timestamp() - interval '5 minutes' THEN 1 ELSE totp_attempts + 1 END,
    totp_window = CASE WHEN totp_window < clock_timestamp() - interval '5 minutes' THEN clock_timestamp() ELSE totp_window END
  WHERE account_id = p_account AND (totp_attempts < 5 OR totp_window < clock_timestamp() - interval '5 minutes')
  RETURNING totp_sealed
$$;

-- Only failures on accounts that hold an operator role are kept, so participants' sign-ins leave nothing here.
CREATE FUNCTION record_operator_auth_failure(p_account uuid, p_kind text, p_network bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH old AS (DELETE FROM public.operator_auth_failures WHERE occurred_at < statement_timestamp() - interval '1 year')
  INSERT INTO public.operator_auth_failures (account_id, kind, network)
  SELECT p_account, p_kind, p_network WHERE EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_account)
$$;

-- Newest first by (occurred_at, row_key). A page continues below the last row of the previous one. Only a super administrator
-- gets rows; the web login still cannot read operator_access or operator_auth_failures. Automatic photo approvals are not listed.
CREATE FUNCTION list_operator_audit(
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

REVOKE EXECUTE ON FUNCTION begin_operator_attempt(uuid), record_operator_auth_failure(uuid, text, bytea),
  list_operator_audit(uuid, text, uuid, text, timestamptz, timestamptz, timestamptz, text, integer) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (40);
