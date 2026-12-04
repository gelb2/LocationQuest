\set ON_ERROR_STOP on
BEGIN;

SELECT current_database() AS lq_database \gset
SELECT has_parameter_privilege(current_user, 'log_parameter_max_length', 'SET') AS lq_can_set_log_limit \gset
SELECT set_config('lq.web_role', :'lq_web_role', true) AS web_role,
       set_config('lq.worker_role', :'lq_worker_role', true) AS worker_role \gset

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

REVOKE CONNECT, TEMPORARY ON DATABASE :"lq_database" FROM PUBLIC;
REVOKE ALL ON DATABASE :"lq_database" FROM :"lq_web_role", :"lq_worker_role";
GRANT CONNECT ON DATABASE :"lq_database" TO :"lq_web_role", :"lq_worker_role";
ALTER ROLE :"lq_web_role" IN DATABASE :"lq_database" SET log_parameter_max_length_on_error = 0;
ALTER ROLE :"lq_worker_role" IN DATABASE :"lq_database" SET log_parameter_max_length_on_error = 0;
\if :lq_can_set_log_limit
ALTER ROLE :"lq_web_role" IN DATABASE :"lq_database" SET log_parameter_max_length = 0;
ALTER ROLE :"lq_worker_role" IN DATABASE :"lq_database" SET log_parameter_max_length = 0;
\endif
ALTER ROLE :"lq_web_role" IN DATABASE :"lq_database" SET statement_timeout = '3500ms';
ALTER ROLE :"lq_web_role" IN DATABASE :"lq_database" SET lock_timeout = '1500ms';
ALTER ROLE :"lq_worker_role" IN DATABASE :"lq_database" SET statement_timeout = '3500ms';
ALTER ROLE :"lq_worker_role" IN DATABASE :"lq_database" SET lock_timeout = '1500ms';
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
  quest_issues, quest_missed_attempts, capture_sessions, quest_submissions, quest_reviews, evidence_files, test_reward_awards, test_reward_claims,
  course_runs, quest_definitions, quest_identities, quest_identity_aliases, quest_copy_variants, quest_course_drafts, schema_migrations
TO :"lq_web_role";

GRANT SELECT (account_id, nickname, operator_ready) ON account_credentials TO :"lq_web_role";
GRANT SELECT (run_id, definition_id) ON course_slots TO :"lq_web_role";
GRANT INSERT, DELETE ON participant_web_sessions TO :"lq_web_role";
GRANT INSERT ON quest_course_drafts, course_runs, quest_definitions, quest_identities, quest_copy_variants, course_slots TO :"lq_web_role";
GRANT UPDATE (title, missions, state, revision, published_run_id, updated_by, updated_at) ON quest_course_drafts TO :"lq_web_role";

GRANT EXECUTE ON FUNCTION
  quest_offer_for_run(uuid,uuid), quest_retry_left(quest_issues,timestamptz), issue_next_quest(uuid,uuid,text,bytea), expire_owned_quest(uuid,uuid),
  count_request(bytea,integer), open_capture(uuid,uuid,text), discard_capture(uuid,uuid,uuid),
  locate_capture(uuid,uuid,uuid,double precision,double precision,real), finalize_evidence(uuid,uuid,uuid,text,bytea,uuid,text,bytea,integer,text),
  review_evidence(uuid,uuid,integer,text,text,text), claim_test_reward(uuid,uuid), remove_own_photos(uuid,uuid[]),
  submit_place(uuid,text,uuid,uuid,jsonb,text), review_place_submission(uuid,uuid,text,text,text),
  create_anonymous_account(), register_nickname(uuid,text,text,bytea), begin_nickname_login(text), finish_nickname_login(uuid,text),
  recover_nickname(text,bytea,text,bytea), link_sns(uuid,text,text,text), join_open_program(uuid,uuid),
  enroll_operator_code(uuid,text), begin_operator_code(uuid), finish_operator_code(uuid,bytea,bigint),
  change_place_availability(uuid,uuid,boolean,text), cancel_place_missions(uuid,uuid,text),
  change_operator_role(uuid,uuid,text,boolean,integer,text), lock_quest_operator(uuid,text[]),
  create_quest_program(uuid,uuid,text,boolean), register_quest_participant(uuid,uuid,uuid),
  change_course_availability(uuid,uuid,integer,boolean,text), lock_course_program(uuid), lock_course_sources(uuid[],uuid[],uuid[])
TO :"lq_web_role";

GRANT EXECUTE ON FUNCTION expire_due_quests(integer), take_evidence_job(), approve_located_evidence(integer), hold_blank_photo(uuid,uuid), finish_evidence_job(uuid,uuid,text,text,text),
  abandoned_captures(integer), forget_captures(uuid[]), remove_expired_sessions(integer)
TO :"lq_worker_role";

COMMIT;
