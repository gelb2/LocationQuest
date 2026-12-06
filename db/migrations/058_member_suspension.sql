-- 회원 관리: 참가자 계정의 이용 정지·해제(사유 필수, 기록), 변경·접속 기록에 회원 정지 종류. 정본: OPERATOR-SECURITY-CANON.md#회원-관리
-- 이전 코드와 함께 돈다: 빈 값 허용 열 하나, 새 표, 새 함수, list_operator_audit 본문에 종류 하나를 더한다. 행은 바꾸지 않는다.

-- When the member was suspended; NULL while the member may play. A suspended member's sessions end and the web reads no session of it.
ALTER TABLE accounts ADD COLUMN suspended_at timestamptz;

-- Every suspension and lift, with the operator and the reason. Never deleted.
CREATE TABLE account_suspension_audit (
  audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts,
  actor_id uuid NOT NULL REFERENCES accounts,
  suspended boolean NOT NULL,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 300),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX account_suspension_audit_by_account ON account_suspension_audit (account_id, audit_id DESC);
CREATE INDEX account_suspension_audit_by_time ON account_suspension_audit (occurred_at DESC);

-- A super administrator suspends or lifts a member (a participant account, never an operator account) with a reason. The change, the
-- end of the member's sessions and the record are one transaction. Returns 'changed', 'unchanged', 'forbidden', 'not_found',
-- 'operator' or 'invalid'.
CREATE FUNCTION change_account_suspension(p_actor uuid, p_account uuid, p_suspend boolean, p_reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_suspended timestamptz;
BEGIN
  IF p_suspend IS NULL OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN RETURN 'invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.account_roles WHERE account_id = p_actor AND role = 'super_admin') THEN RETURN 'forbidden'; END IF;
  IF EXISTS (SELECT 1 FROM public.operator_accounts WHERE account_id = p_account) THEN RETURN 'operator'; END IF;
  SELECT suspended_at INTO v_suspended FROM public.accounts WHERE account_id = p_account FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF (v_suspended IS NOT NULL) = p_suspend THEN RETURN 'unchanged'; END IF;
  UPDATE public.accounts SET suspended_at = CASE WHEN p_suspend THEN clock_timestamp() END WHERE account_id = p_account;
  IF p_suspend THEN DELETE FROM public.participant_web_sessions WHERE account_id = p_account; END IF;
  INSERT INTO public.account_suspension_audit (account_id, actor_id, suspended, reason) VALUES (p_account, p_actor, p_suspend, btrim(p_reason));
  RETURN 'changed';
END;
$$;

-- 055's audit list with the members' suspensions and lifts (kind `member`). An anonymous member, without a nickname, reads `익명 <4 letters>`.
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
       coalesce(public.account_name(a.account_id), a.account_id::text) AS subject, a.account_id::text AS target, a.role AS detail, a.granted AS flag,
       a.reason, NULL::text AS network
     FROM public.operator_role_audit a
     WHERE p_kind IN ('all', 'role') AND (p_who IS NULL OR p_who IN (a.actor_id, a.account_id))
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND coalesce(public.account_name(a.account_id), a.account_id::text) ILIKE v_like
       AND (a.occurred_at, 'role:' || a.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT a.occurred_at, 'enrollment:' || a.audit_id, 'enrollment', a.actor_id, coalesce(public.account_name(a.account_id), a.account_id::text),
       a.account_id::text, NULL, a.removed, a.reason, NULL
     FROM public.operator_enrollment_audit a
     WHERE p_kind IN ('all', 'enrollment') AND (p_who IS NULL OR p_who IN (a.actor_id, a.account_id))
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND coalesce(public.account_name(a.account_id), a.account_id::text) ILIKE v_like
       AND (a.occurred_at, 'enrollment:' || a.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT a.occurred_at, 'account:' || a.audit_id, 'account', a.actor_id, o.username, a.account_id::text, a.action, NULL, a.reason, NULL
     FROM public.operator_account_audit a JOIN public.operator_accounts o USING (account_id)
     WHERE p_kind IN ('all', 'account') AND (p_who IS NULL OR p_who IN (a.actor_id, a.account_id))
       AND a.occurred_at >= v_from AND a.occurred_at < v_until AND o.username ILIKE v_like
       AND (a.occurred_at, 'account:' || a.audit_id) < (v_at, v_key)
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
    (SELECT x.occurred_at, 'failure:' || x.failure_id, 'failure', x.account_id, coalesce(public.account_name(x.account_id), x.account_id::text),
       x.account_id::text, x.kind, NULL, NULL, encode(substring(x.network FROM 1 FOR 4), 'hex')
     FROM public.operator_auth_failures x
     WHERE p_kind IN ('all', 'failure') AND (p_who IS NULL OR x.account_id = p_who)
       AND x.occurred_at >= v_from AND x.occurred_at < v_until AND coalesce(public.account_name(x.account_id), x.account_id::text) ILIKE v_like
       AND (x.occurred_at, 'failure:' || x.failure_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
    UNION ALL
    (SELECT m.occurred_at, 'member:' || m.audit_id, 'member', m.actor_id,
       coalesce(public.account_name(m.account_id), '익명 ' || upper(left(md5(m.account_id::text), 4))), m.account_id::text, NULL, m.suspended, m.reason, NULL
     FROM public.account_suspension_audit m
     WHERE p_kind IN ('all', 'member') AND (p_who IS NULL OR p_who IN (m.actor_id, m.account_id))
       AND m.occurred_at >= v_from AND m.occurred_at < v_until
       AND coalesce(public.account_name(m.account_id), '익명 ' || upper(left(md5(m.account_id::text), 4))) ILIKE v_like
       AND (m.occurred_at, 'member:' || m.audit_id) < (v_at, v_key)
     ORDER BY 1 DESC, 2 DESC LIMIT v_limit)
  )
  SELECT e.at, e.key, e.kind, e.actor, public.account_name(e.actor), e.subject, e.target, e.detail, e.flag, e.reason, e.network
  FROM events e
  ORDER BY e.at DESC, e.key DESC LIMIT v_limit;
END;
$$;


REVOKE EXECUTE ON FUNCTION change_account_suspension(uuid, uuid, boolean, text) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (58);
