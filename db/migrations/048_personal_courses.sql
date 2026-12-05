-- 참가자 AI가 만든 개인 코스를 참가자 한 사람의 비공개 프로그램으로 저장한다. 표 하나, 함수 하나, 닫은 계정의 개인 코스를 지우는 트리거를 더한다.
-- 기존 행은 바꾸지 않는다. 정본: USER-LLM-CANON.md#개인-코스

-- One personal course: its private program, the run published in the same transaction, the request it answers and the AI host.
CREATE TABLE personal_courses (
  program_id uuid PRIMARY KEY REFERENCES programs,
  account_id uuid NOT NULL REFERENCES accounts,
  run_id uuid NOT NULL UNIQUE REFERENCES course_runs DEFERRABLE INITIALLY DEFERRED,
  request_digest bytea NOT NULL CHECK (octet_length(request_digest) = 32),
  origin text NOT NULL DEFAULT 'assist-mcp' CHECK (origin = 'assist-mcp'),
  origin_client text NOT NULL CHECK (char_length(origin_client) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (account_id, request_digest)
);
CREATE INDEX personal_courses_by_account ON personal_courses (account_id, created_at DESC);

-- Starts a personal course in the caller's transaction, which then publishes the run. The same request gives the course made for it;
-- past the daily limit (Korean days) nothing is written. The account row lock makes repeats and the limit hold under concurrent calls.
CREATE FUNCTION begin_personal_course(p_account uuid, p_client text, p_digest bytea, p_program uuid, p_run uuid, p_name text, p_daily integer)
RETURNS TABLE (outcome text, run_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM public.accounts WHERE account_id = p_account AND closed_at IS NULL FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'closed'::text, NULL::uuid; RETURN; END IF;
  RETURN QUERY SELECT 'existing'::text, c.run_id FROM public.personal_courses c WHERE c.account_id = p_account AND c.request_digest = p_digest;
  IF FOUND THEN RETURN; END IF;
  IF (SELECT count(*) FROM public.personal_courses c WHERE c.account_id = p_account
      AND c.created_at >= date_trunc('day', clock_timestamp() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul') >= p_daily THEN
    RETURN QUERY SELECT 'limit'::text, NULL::uuid; RETURN;
  END IF;
  INSERT INTO public.programs (program_id, name, created_by, created_at, open_join) VALUES (p_program, p_name, p_account, clock_timestamp(), false);
  INSERT INTO public.program_participations (program_id, account_id, registered_by, registered_at)
    VALUES (p_program, p_account, p_account, clock_timestamp());
  INSERT INTO public.personal_courses (program_id, account_id, run_id, request_digest, origin_client)
    VALUES (p_program, p_account, p_run, p_digest, p_client);
  RETURN QUERY SELECT 'new'::text, p_run;
END;
$$;

-- A closed account's personal courses go: the link is deleted and the run stops issuing. Mission results stay without an owner,
-- as close_account leaves the others.
CREATE FUNCTION end_personal_courses() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  UPDATE public.course_runs SET paused_at = coalesce(paused_at, clock_timestamp())
  WHERE program_id IN (SELECT program_id FROM public.personal_courses WHERE account_id = NEW.account_id);
  DELETE FROM public.personal_courses WHERE account_id = NEW.account_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER accounts_end_personal_courses AFTER UPDATE OF closed_at ON accounts
  FOR EACH ROW WHEN (OLD.closed_at IS NULL AND NEW.closed_at IS NOT NULL) EXECUTE FUNCTION end_personal_courses();

REVOKE EXECUTE ON FUNCTION begin_personal_course(uuid,text,bytea,uuid,uuid,text,integer), end_personal_courses() FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (48);
