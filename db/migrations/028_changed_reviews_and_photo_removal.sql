BEGIN;

-- A participant can remove a submitted photo. The receipt, the decisions and the file hash stay.
ALTER TABLE evidence_files ADD COLUMN removed_at timestamptz;
ALTER TABLE evidence_files DROP CONSTRAINT evidence_files_inspection_state_check;
ALTER TABLE evidence_files ADD CONSTRAINT evidence_files_inspection_state_check
  CHECK (inspection_state IN ('queued', 'ready', 'bad_file', 'inspection_failed', 'removed')
    AND (inspection_state = 'removed') = (removed_at IS NOT NULL));

-- The caller deletes the returned files before it commits. A photo under inspection is left alone.
CREATE FUNCTION remove_own_photos(p_account uuid, p_files uuid[]) RETURNS TABLE (object_key uuid, preview_version text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  photo record;
  v_now timestamptz;
  v_decision text;
BEGIN
  FOR photo IN
    SELECT file.file_id, file.object_key, file.preview_version, submission.submission_id, submission.capture_session_id, submission.status,
      issue.issue_id, issue.state_version, issue.deadline_at
    FROM public.evidence_files file JOIN public.quest_submissions submission USING (submission_id) JOIN public.quest_issues issue USING (issue_id)
    JOIN public.program_participations participant USING (participation_id)
    WHERE participant.account_id = p_account AND file.file_id = ANY(p_files) AND file.inspection_state NOT IN ('queued', 'removed')
    ORDER BY issue.issue_id, submission.attempt_no FOR UPDATE OF issue, submission, file
  LOOP
    v_now := clock_timestamp();
    IF photo.status = 'pending' THEN
      v_decision := CASE WHEN photo.deadline_at < v_now THEN 'failed' ELSE 'needs_resubmission' END;
      INSERT INTO public.quest_reviews (issue_id, submission_id, reviewer_id, request_key, state_version, decision, reason, reviewed_at)
      VALUES (photo.issue_id, photo.submission_id, p_account, 'removed', photo.state_version + 1, v_decision, '심사 전에 사진을 지웠습니다.', v_now);
      UPDATE public.quest_submissions SET status = v_decision WHERE submission_id = photo.submission_id;
      UPDATE public.quest_issues SET state = v_decision, state_version = photo.state_version + 1 WHERE issue_id = photo.issue_id;
      INSERT INTO public.quest_events VALUES (photo.issue_id, photo.state_version + 1, 'in_review', v_decision, p_account, v_now);
    END IF;
    UPDATE public.evidence_files SET inspection_state = 'removed', removed_at = v_now, preview_version = NULL, exif_status = NULL
      WHERE file_id = photo.file_id;
    UPDATE public.capture_sessions SET distance_m = NULL, accuracy_m = NULL WHERE capture_session_id = photo.capture_session_id;
    RETURN QUERY SELECT photo.object_key, photo.preview_version;
  END LOOP;
END;
$$;
REVOKE EXECUTE ON FUNCTION remove_own_photos(uuid,uuid[]) FROM PUBLIC;

DO $$
DECLARE
  change record;
  definition text;
BEGIN
  FOR change IN SELECT * FROM (VALUES
    -- A reviewer can turn the decision on the latest photo around. Every decision keeps its own row.
    ('review_evidence(uuid,uuid,integer,text,text,text)'::regprocedure,
      'v_issue.state <> ''in_review'' OR v_submission.status <> ''pending'' THEN',
      'NOT (CASE
      WHEN v_submission.status = ''pending'' THEN v_issue.state = ''in_review''
      ELSE p_decision = CASE v_submission.status WHEN ''approved'' THEN ''failed'' ELSE ''approved'' END
        AND v_issue.state IN (''approved'', ''failed'', ''needs_resubmission'', ''expired'')
        AND NOT EXISTS (SELECT 1 FROM quest_submissions later WHERE later.issue_id = v_issue.issue_id AND later.attempt_no > v_submission.attempt_no)
    END) THEN'),
    ('review_evidence(uuid,uuid,integer,text,text,text)'::regprocedure,
      'VALUES (v_issue.issue_id, v_issue.participation_id);',
      'VALUES (v_issue.issue_id, v_issue.participation_id) ON CONFLICT (issue_id) DO NOTHING;'),
    -- An award counts only while its mission is approved.
    ('claim_test_reward(uuid,uuid)'::regprocedure,
      'JOIN program_participations participant USING (participation_id)',
      'JOIN program_participations participant USING (participation_id)
  JOIN quest_issues issue ON issue.issue_id = award.issue_id AND issue.state = ''approved'''),
    -- A corrected place stays paused until an operator opens it.
    ('review_place_submission(uuid,uuid,text,text,text)'::regprocedure,
      'SET status = ''active'', current_public_version_id',
      'SET status = CASE status WHEN ''paused'' THEN status ELSE ''active'' END, current_public_version_id')
  ) AS listed (target, old, new) LOOP
    definition := pg_get_functiondef(change.target);
    IF strpos(definition, change.old) = 0 THEN RAISE EXCEPTION 'Unexpected definition of %', change.target; END IF;
    EXECUTE replace(definition, change.old, change.new);
  END LOOP;
END;
$$;

INSERT INTO schema_migrations (version) VALUES (28);

COMMIT;
