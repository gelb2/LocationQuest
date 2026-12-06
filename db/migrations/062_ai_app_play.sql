-- AI 앱의 미션 수락·사진 제출(사용자 지시 2026-12-07 "일부러 막지 마"): 위치 없이 받은 미션과 AI 앱으로 낸 사진을 표시하고, 그 사진은
-- 자동 승인하지 않고 운영자 심사로 보낸다. 칸 이름은 cms의 심사 화면 제안을 따른다. 정본: USER-LLM-CANON.md#ai-앱-수락제출
-- 이전 코드와 함께 돈다: 기본값이 있는 칸 셋, 함수 둘을 더하고 자동 승인 함수에 조건 하나를 더한다. 기존 행은 기본값을 받는다.

-- A mission received without the participant's location (an AI app over MCP has none).
ALTER TABLE quest_issues ADD COLUMN accepted_without_location boolean NOT NULL DEFAULT false;

-- How a photo came in, and the AI app that sent it over MCP (its name is mcp_clients.client_name).
ALTER TABLE quest_submissions ADD COLUMN submitted_via text NOT NULL DEFAULT 'game' CHECK (submitted_via IN ('game', 'mcp', 'chat'));
ALTER TABLE quest_submissions ADD COLUMN mcp_client_id text REFERENCES mcp_clients ON DELETE SET NULL;

-- The account's own open mission, just received through an AI app without a location.
CREATE FUNCTION mark_issue_without_location(p_account uuid, p_issue uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH marked AS (
    UPDATE public.quest_issues issue SET accepted_without_location = true
    FROM public.program_participations participant
    WHERE participant.participation_id = issue.participation_id AND participant.account_id = p_account AND issue.issue_id = p_issue
      AND issue.state IN ('issued', 'needs_resubmission')
    RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM marked)
$$;

-- The account's own pending photo, sent through an AI app over MCP.
CREATE FUNCTION mark_mcp_submission(p_account uuid, p_submission uuid, p_client text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH marked AS (
    UPDATE public.quest_submissions submission SET submitted_via = 'mcp', mcp_client_id = p_client
    FROM public.quest_issues issue JOIN public.program_participations participant USING (participation_id)
    WHERE submission.issue_id = issue.issue_id AND participant.account_id = p_account AND submission.submission_id = p_submission
      AND submission.status = 'pending' AND EXISTS (SELECT 1 FROM public.mcp_clients WHERE client_id = p_client)
    RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM marked)
$$;

-- 039's automatic approval for photos taken in the game only: one sent through an AI app or the chat waits for an operator.
CREATE OR REPLACE FUNCTION approve_located_evidence(p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  entry record;
  approved integer := 0;
  v_hold text;
  v_now timestamptz;
BEGIN
  IF NOT (SELECT auto_approve FROM public.operations_settings) THEN RETURN 0; END IF;
  FOR entry IN
    SELECT issue.issue_id, issue.participation_id, issue.state_version, submission.submission_id
    FROM public.quest_issues issue
    JOIN public.quest_submissions submission USING (issue_id)
    JOIN public.evidence_files file USING (submission_id)
    JOIN public.capture_sessions session ON session.capture_session_id = submission.capture_session_id
    WHERE issue.state = 'in_review' AND submission.status = 'pending' AND submission.hold IS NULL AND submission.submitted_via = 'game'
      AND file.inspection_state = 'ready' AND session.distance_m <= 15 AND session.accuracy_m <= 30
    ORDER BY submission.accepted_at LIMIT least(greatest(p_limit, 0), 100)
    FOR UPDATE OF issue, submission SKIP LOCKED
  LOOP
    v_hold := public.photo_hold(entry.submission_id);
    IF v_hold IS NOT NULL THEN
      UPDATE public.quest_submissions SET hold = v_hold WHERE submission_id = entry.submission_id;
      CONTINUE;
    END IF;
    v_now := clock_timestamp();
    INSERT INTO public.quest_reviews (issue_id, submission_id, reviewer_id, request_key, state_version, decision, reason, reviewed_at)
    VALUES (entry.issue_id, entry.submission_id, '00000000-0000-4000-8000-000000000015', 'location',
      entry.state_version + 1, 'approved', '촬영 지점 15m 안에서 찍은 사진입니다.', v_now);
    UPDATE public.quest_submissions SET status = 'approved' WHERE submission_id = entry.submission_id;
    UPDATE public.quest_issues SET state = 'approved', state_version = entry.state_version + 1 WHERE issue_id = entry.issue_id;
    INSERT INTO public.quest_events VALUES (entry.issue_id, entry.state_version + 1, 'in_review', 'approved',
      '00000000-0000-4000-8000-000000000015', v_now);
    INSERT INTO public.test_reward_awards (issue_id, participation_id) VALUES (entry.issue_id, entry.participation_id);
    approved := approved + 1;
  END LOOP;
  RETURN approved;
END;
$$;

REVOKE EXECUTE ON FUNCTION mark_issue_without_location(uuid, uuid), mark_mcp_submission(uuid, uuid, text) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (62);
