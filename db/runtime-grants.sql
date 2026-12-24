\set ON_ERROR_STOP on
BEGIN;

SELECT set_config('lq.web_role', :'lq_web_role', true), set_config('lq.worker_role', :'lq_worker_role', true);

DO $$
DECLARE
  web_name text := current_setting('lq.web_role');
  worker_name text := current_setting('lq.worker_role');
BEGIN
  IF web_name = worker_name OR web_name = current_user OR worker_name = current_user THEN
    RAISE EXCEPTION 'Select different runtime logins owned outside the migration process';
  END IF;
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN (web_name, worker_name) AND rolcanlogin
      AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) <> 2
    OR EXISTS (SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member
      WHERE r.rolname IN (web_name, worker_name))
    OR EXISTS (SELECT 1 FROM pg_database d JOIN pg_roles r ON r.oid = d.datdba
      WHERE d.datname = current_database() AND r.rolname IN (web_name, worker_name)) THEN
    RAISE EXCEPTION 'Runtime roles must be independent restricted logins';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_namespace n JOIN pg_roles r ON r.oid = n.nspowner
    WHERE n.nspname = 'public' AND r.rolname IN (web_name, worker_name)
    UNION ALL
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_roles r ON r.oid = c.relowner
    WHERE n.nspname = 'public' AND r.rolname IN (web_name, worker_name)
    UNION ALL
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace JOIN pg_roles r ON r.oid = p.proowner
    WHERE n.nspname = 'public' AND r.rolname IN (web_name, worker_name)
  ) THEN
    RAISE EXCEPTION 'Runtime roles must not own schema objects';
  END IF;
END;
$$;

DO $$
DECLARE
  runtime text;
BEGIN
  EXECUTE format('REVOKE CONNECT, TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
  FOREACH runtime IN ARRAY ARRAY[current_setting('lq.web_role'), current_setting('lq.worker_role')] LOOP
    EXECUTE format('REVOKE ALL ON DATABASE %I FROM %I', current_database(), runtime);
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), runtime);
    EXECUTE format('ALTER ROLE %I IN DATABASE %I SET log_parameter_max_length_on_error = 0', runtime, current_database());
    IF has_parameter_privilege(current_user, 'log_parameter_max_length', 'SET') THEN
      EXECUTE format('ALTER ROLE %I IN DATABASE %I SET log_parameter_max_length = 0', runtime, current_database());
    END IF;
    EXECUTE format('ALTER ROLE %I IN DATABASE %I SET statement_timeout = %L', runtime, current_database(), '3500ms');
    EXECUTE format('ALTER ROLE %I IN DATABASE %I SET lock_timeout = %L', runtime, current_database(), '1500ms');
  END LOOP;
END;
$$;
REVOKE ALL ON SCHEMA public FROM :"lq_web_role", :"lq_worker_role";
GRANT USAGE ON SCHEMA public TO :"lq_web_role", :"lq_worker_role";
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, :"lq_web_role", :"lq_worker_role";
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, :"lq_web_role", :"lq_worker_role";
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM :"lq_web_role", :"lq_worker_role";
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

GRANT SELECT ON
  accounts, account_roles, operator_role_audit, participant_web_identities, participant_web_sessions,
  places, place_versions, place_entrance_versions, place_items, place_observations,
  place_sources, place_version_sources, place_submissions, programs, program_participations,
  quest_issues, quest_missed_attempts, quest_skips, capture_sessions, quest_submissions, quest_reviews, evidence_files, test_reward_awards, test_reward_claims,
  course_runs, quest_definitions, quest_identities, quest_identity_aliases, quest_copy_variants, quest_course_drafts, race_friends, screen_failures, schema_migrations,
  source_snapshots, place_candidates, operator_enrollment_audit, quest_course_draft_revisions, operations_settings, operations_settings_audit,
  mcp_clients, mcp_grants, job_runs, program_invite_redemptions, place_features, action_templates, personal_courses, mcp_tool_events
TO :"lq_web_role";

GRANT SELECT (account_id, nickname, operator_ready, enroll_expires_at) ON account_credentials TO :"lq_web_role";
GRANT SELECT (invite_id, program_id, max_uses, used_count, expires_at, created_by, created_at, revoked_by, revoked_at, revoke_reason) ON program_invites TO :"lq_web_role";
-- position: a personal course lists its places in walking order (2026-12-13). The missions stay in quest_definitions' own grants.
GRANT SELECT (run_id, position, definition_id) ON course_slots TO :"lq_web_role";
GRANT SELECT ON place_feature_sources TO :"lq_web_role";
GRANT INSERT, DELETE, UPDATE (expires_at) ON participant_web_sessions TO :"lq_web_role";
GRANT INSERT ON race_friends TO :"lq_web_role";
GRANT INSERT (account_id, page, network) ON operator_access TO :"lq_web_role";
GRANT INSERT ON quest_course_drafts, course_runs, quest_definitions, quest_identities, quest_copy_variants, course_slots TO :"lq_web_role";
GRANT UPDATE (title, missions, state, revision, published_run_id, updated_by, updated_at) ON quest_course_drafts TO :"lq_web_role";

-- Not granted: change_place_availability and cancel_place_missions run inside set_place_availability and pause_places (045) and from
-- the owner's course command; mcp_token_grant (051) replaced mcp_token_account.
GRANT EXECUTE ON FUNCTION
  quest_offer_for_run(uuid,uuid), quest_retry_left(quest_issues,timestamptz), issue_next_quest(uuid,uuid,text,bytea), expire_owned_quest(uuid,uuid), skip_quest(uuid,uuid,text),
  count_request(bytea,integer), count_failures(jsonb), open_capture(uuid,uuid,text), discard_capture(uuid,uuid,uuid),
  locate_capture(uuid,uuid,uuid,double precision,double precision,real), finalize_evidence(uuid,uuid,uuid,text,bytea,uuid,text,bytea,integer,text),
  review_evidence(uuid,uuid,integer,text,text,text), claim_test_reward(uuid,uuid), remove_own_photos(uuid,uuid[]),
  answer_location(uuid,boolean), close_account(uuid),
  submit_place(uuid,text,uuid,uuid,jsonb,text), review_place_submission(uuid,uuid,text,text,text),
  create_anonymous_account(), register_nickname(uuid,text,text,bytea), begin_nickname_login(text), finish_nickname_login(uuid,text),
  recover_nickname(text,bytea,text,bytea), link_sns(uuid,text,text,text), join_open_program(uuid,uuid),
  record_operator_auth_failure(uuid,text,bytea),
  list_operator_audit(uuid,text,uuid,text,timestamptz,timestamptz,timestamptz,text,integer), lock_quest_operator(uuid,text[]),
  create_quest_program(uuid,uuid,text,boolean), register_quest_participant(uuid,uuid,uuid),
  change_course_availability(uuid,uuid,integer,boolean,text), lock_course_program(uuid), lock_course_sources(uuid[],uuid[],uuid[]),
  begin_personal_course(uuid,text,bytea,uuid,uuid,text,integer), mcp_live_grants(uuid), mark_issue_without_location(uuid,uuid), mark_mcp_submission(uuid,uuid,text),
  receive_source_snapshot(uuid,uuid,jsonb,text,jsonb), decide_place_candidate(uuid,uuid,integer,text,text,text,text),
  source_distance_m(double precision,double precision,double precision,double precision),
  source_names_agree(text,text), source_shape_points(double precision,double precision,jsonb,double precision,double precision),
  source_point_segment_m(double precision,double precision,double precision,double precision,double precision,double precision),
  source_segment_gap_m(double precision,double precision,double precision,double precision,double precision,double precision,double precision,double precision),
  source_shape_gap_m(double precision,double precision,jsonb,double precision,double precision,jsonb), source_second_source_m(place_candidates,place_candidates),
  change_operations_settings(uuid,integer,boolean,boolean,boolean,text),
  mcp_register_client(text,text,text[]), mcp_approve(uuid,text,text,text,text,text,bytea),
  mcp_exchange_code(bytea,text,text,text,text,bytea,bytea,integer,integer), mcp_refresh(bytea,text,text,bytea,bytea,integer,integer),
  mcp_revoke(bytea,text), mcp_disconnect(uuid,uuid), mcp_keep_metadata_client(text,text,text[]),
  mcp_token_grant(bytea,text), mcp_token_seconds(bytea), record_mcp_tool_event(text,text,text,text,text,uuid,uuid,uuid), retry_evidence_inspection(uuid,uuid,text),
  set_place_availability(uuid,uuid,boolean,text,boolean), pause_places(uuid,uuid[],uuid[],text,boolean),
  create_program_invite(uuid,uuid,uuid,bytea,integer,timestamptz), revoke_program_invite(uuid,uuid,text), redeem_program_invite(uuid,bytea),
  program_invite_state(bytea)
TO :"lq_web_role";

GRANT EXECUTE ON FUNCTION expire_due_quests(integer), take_evidence_job(), approve_located_evidence(integer), hold_blank_photo(uuid,uuid), finish_evidence_job(uuid,uuid,text,text,text),
  abandoned_captures(integer), forget_captures(uuid[]), remove_expired_sessions(integer),
  begin_job_run(text,text,integer), finish_job_run(uuid,text,integer,integer,jsonb,text)
TO :"lq_worker_role";

-- Field checks of place features with a photo: SOURCE-PIPELINE-CANON.md#현장-확인
GRANT SELECT ON place_feature_checks TO :"lq_web_role";
GRANT EXECUTE ON FUNCTION
  record_feature_check(uuid,uuid,uuid,integer,text,text,text,uuid,bytea,integer,text,double precision,double precision,real),
  add_feature_on_site(uuid,uuid,text,text,text,uuid,bytea,integer,text,double precision,double precision,real), course_check_places(uuid,uuid)
TO :"lq_web_role";

-- Features a new source file changed, put back to waiting for a field check: SOURCE-PIPELINE-CANON.md#새-판본이-바꾼-장소-특징
GRANT SELECT ON place_feature_rechecks TO :"lq_web_role";
GRANT EXECUTE ON FUNCTION recheck_source_features(uuid,uuid,uuid[],integer[],text[],text) TO :"lq_web_role";

-- Operator accounts apart from participants, signed in at /admin/login: OPERATOR-SECURITY-CANON.md#최고관리자-계정
-- The web reads names and states, never password hashes, authenticator secrets or session tokens; set_operator_password and
-- ensure_admin_operator are the owner's alone. The participant-session operator functions before 055 are no longer granted.
-- claim_operator_password stores the first password of an account without one at /admin/login (2026-12-06, 057).
GRANT SELECT (account_id, username, has_password, enrolled, password_set_at, created_by, created_at, moved_from) ON operator_accounts TO :"lq_web_role";
GRANT SELECT ON operator_account_audit TO :"lq_web_role";
GRANT EXECUTE ON FUNCTION
  account_name(uuid), begin_operator_login(text), open_operator_session(uuid,text,bytea,integer), read_operator_session(bytea),
  close_operator_session(bytea), begin_operator_totp(uuid), enroll_operator_totp(uuid,text), finish_operator_totp(uuid,bytea,bigint),
  create_operator_account(uuid,text,text[],text,text), reset_operator_totp(uuid,uuid,integer,text), change_operator_account_role(uuid,uuid,text,boolean,integer,text),
  claim_operator_password(text,text)
TO :"lq_web_role";

-- Members (participant accounts) for the operator site: suspension by a super administrator, recorded. OPERATOR-SECURITY-CANON.md#회원-관리
GRANT SELECT ON account_suspension_audit TO :"lq_web_role";
GRANT EXECUTE ON FUNCTION change_account_suspension(uuid,uuid,boolean,text) TO :"lq_web_role";

-- AI usage: participant MCP and web chat tool calls and web chat exchanges, written through two functions, read by the AI 사용 기록
-- screen and the record screen, deleted only by the participant's own forget_ai_usage. USER-LLM-CANON.md#ai-사용-기록
GRANT SELECT ON ai_chat_turns, ai_tool_calls TO :"lq_web_role";
GRANT EXECUTE ON FUNCTION record_ai_tool_call(text,uuid,text,uuid,text,jsonb,text,text), record_ai_chat_turn(uuid,uuid,text,text,text,jsonb,jsonb,jsonb),
  forget_ai_usage(uuid) TO :"lq_web_role";

-- 접근 암호 확인과 판본 읽기는 웹 역할에서만 한다.
GRANT SELECT (singleton, version, changed_at) ON site_access_settings TO :"lq_web_role";
GRANT EXECUTE ON FUNCTION begin_site_access_attempt(bytea), record_site_access_failure(bytea),
  change_site_access_password(uuid,integer,text) TO :"lq_web_role";

-- 서울 건물 자동 제작기와 편집기(065): 웹은 표를 읽고 설정 저장, 되돌리기, 자료 표시, 발행을 장소 관리자 확인이 든 함수로만 한다.
-- 사용 기록과 구역 결과(record_building_use, record_building_zone_result)는 DB 소유자의 실행기만 쓴다.
GRANT SELECT ON building_landmarks, building_references, building_searches, building_settings, building_models, building_comparisons,
  building_use, building_zone_results, building_releases, building_source_use TO :"lq_web_role";
GRANT EXECUTE ON FUNCTION
  upsert_building_landmark(uuid,text,text,text,text,text,text,double precision,double precision,text[],jsonb,text[],text,text),
  save_building_settings(uuid,text,integer,jsonb,text,text,uuid,text,jsonb), restore_building_settings(uuid,text,integer),
  record_building_search(uuid,text,text,integer,integer,text[],text,uuid),
  add_building_reference(uuid,text,integer,text[],text,text,text,text,text,date,text,boolean,jsonb,uuid,bytea),
  mark_reference_used(uuid,uuid), mark_reference_unused(uuid,uuid,text), set_reference_camera(uuid,uuid,jsonb),
  record_building_model(uuid,text,text,integer,integer,uuid),
  record_building_comparison(uuid,text,text,text,uuid,uuid,jsonb,text,uuid), judge_building_comparison(uuid,uuid,uuid,text,jsonb),
  publish_building_release(uuid,text,jsonb,integer,text)
TO :"lq_web_role";

-- 아르고스 문구(068): 웹은 판본과 내보낸 기록을 읽고, 저장과 내보내기 기록은 최고관리자 확인이 든 함수로만 한다. OPERATOR-SECURITY-CANON.md#아르고스-문구
GRANT SELECT ON argos_copy_versions, argos_copy_releases TO :"lq_web_role";
GRANT EXECUTE ON FUNCTION save_argos_copy(uuid,text,jsonb), record_argos_copy_release(uuid,integer,integer) TO :"lq_web_role";

-- 게임모드 코스와 서울 관광코스 목록(070): 웹은 판본을 읽고, 저장은 최고관리자 확인이 든 함수로만 한다. OPERATOR-SECURITY-CANON.md#지도-코스-조절
GRANT SELECT ON map_course_versions TO :"lq_web_role";
GRANT EXECUTE ON FUNCTION save_map_course(uuid,text,integer,jsonb) TO :"lq_web_role";

COMMIT;
