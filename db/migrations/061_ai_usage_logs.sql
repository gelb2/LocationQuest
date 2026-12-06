-- AI usage the server sees ([AI 사용 기록](../../USER-LLM-CANON.md#ai-사용-기록), [저장 항목](../../PRIVACY-CANON.md#저장-항목)): each participant
-- MCP tool call from an AI app and each web chat tool call, with its arguments less any coordinates, and each typed web chat exchange
-- (question, answer, the tools the engine called, the cards it offered and what the answer check did). The conversation inside an AI app never reaches this server.
-- Rows go after 90 days, when the account closes, and when the participant deletes them from the record screen.

CREATE TABLE ai_chat_turns (
  turn_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  account_id uuid REFERENCES accounts,
  engine text NOT NULL CHECK (engine ~ '^[a-z0-9_-]{1,40}$'),
  question text NOT NULL CHECK (char_length(question) BETWEEN 1 AND 2000),
  answer text NOT NULL CHECK (char_length(answer) <= 8000),
  tools jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(tools) = 'array' AND octet_length(tools::text) <= 8000),
  cards jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(cards) = 'array' AND octet_length(cards::text) <= 8000),
  guard jsonb CHECK (guard IS NULL OR jsonb_typeof(guard) = 'object' AND octet_length(guard::text) <= 4000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ai_chat_turns_by_time ON ai_chat_turns (created_at DESC);
CREATE INDEX ai_chat_turns_by_account ON ai_chat_turns (account_id, created_at DESC) WHERE account_id IS NOT NULL;

-- via: mcp is an AI app on /mcp (always an account and its app), chat_engine a tool the web chat's AI called, chat_button a quick button
-- or a card the person pressed in the web chat. The operator MCP stays in mcp_tool_events.
CREATE TABLE ai_tool_calls (
  call_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  via text NOT NULL CHECK (via IN ('mcp', 'chat_engine', 'chat_button')),
  account_id uuid REFERENCES accounts,
  client_id text REFERENCES mcp_clients,
  conversation_id uuid,
  tool text NOT NULL CHECK (tool ~ '^[a-z_]{1,40}$'),
  arguments jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(arguments) = 'object' AND octet_length(arguments::text) <= 2000),
  outcome text NOT NULL CHECK (outcome IN ('ok', 'refused', 'failed')),
  code text CHECK (code ~ '^[A-Z_]{1,40}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (CASE WHEN via = 'mcp' THEN client_id IS NOT NULL AND account_id IS NOT NULL ELSE client_id IS NULL END)
);
CREATE INDEX ai_tool_calls_by_time ON ai_tool_calls (created_at DESC);
CREATE INDEX ai_tool_calls_by_account ON ai_tool_calls (account_id, created_at DESC) WHERE account_id IS NOT NULL;

-- The web role writes only through these two and reads the tables; it deletes nothing.
CREATE FUNCTION record_ai_tool_call(
  p_via text, p_account uuid, p_client text, p_conversation uuid, p_tool text, p_arguments jsonb, p_outcome text, p_code text
) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO public.ai_tool_calls (via, account_id, client_id, conversation_id, tool, arguments, outcome, code)
  VALUES (p_via, p_account, p_client, p_conversation, p_tool, coalesce(p_arguments, '{}'), p_outcome, p_code)
$$;

CREATE FUNCTION record_ai_chat_turn(
  p_conversation uuid, p_account uuid, p_engine text, p_question text, p_answer text, p_tools jsonb, p_cards jsonb, p_guard jsonb
) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO public.ai_chat_turns (conversation_id, account_id, engine, question, answer, tools, cards, guard)
  VALUES (p_conversation, p_account, p_engine, p_question, p_answer, coalesce(p_tools, '[]'), coalesce(p_cards, '[]'), p_guard)
$$;

-- The participant's own delete from the record screen: every exchange and tool call of the account. Returns how many rows went.
CREATE FUNCTION forget_ai_usage(p_account uuid) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH turns AS (DELETE FROM public.ai_chat_turns WHERE account_id = p_account RETURNING 1),
       calls AS (DELETE FROM public.ai_tool_calls WHERE account_id = p_account RETURNING 1)
  SELECT ((SELECT count(*) FROM turns) + (SELECT count(*) FROM calls))::integer
$$;

-- A closed account's AI usage goes with it, as its personal courses do (048).
CREATE FUNCTION forget_closed_ai_usage() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM public.forget_ai_usage(NEW.account_id);
  RETURN NEW;
END;
$$;
CREATE TRIGGER accounts_forget_ai_usage AFTER UPDATE OF closed_at ON accounts
  FOR EACH ROW WHEN (OLD.closed_at IS NULL AND NEW.closed_at IS NOT NULL) EXECUTE FUNCTION forget_closed_ai_usage();

-- 055's hourly removal, and AI usage after 90 days.
CREATE OR REPLACE FUNCTION remove_expired_sessions(p_limit integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  DELETE FROM public.request_counts WHERE ends_at <= clock_timestamp();
  DELETE FROM public.screen_failures WHERE day < (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date - 30;
  DELETE FROM public.ai_chat_turns WHERE created_at < statement_timestamp() - interval '90 days';
  DELETE FROM public.ai_tool_calls WHERE created_at < statement_timestamp() - interval '90 days';
  UPDATE public.capture_sessions session SET distance_m = NULL, accuracy_m = NULL
  WHERE distance_m IS NOT NULL AND located_at < statement_timestamp() - interval '30 days'
    AND NOT EXISTS (SELECT 1 FROM public.quest_submissions photo
      WHERE photo.capture_session_id = session.capture_session_id AND photo.status = 'pending');
  UPDATE public.capture_sessions SET located_at = NULL
  WHERE distance_m IS NULL AND located_at < statement_timestamp() - interval '6 months';
  DELETE FROM public.operator_access WHERE opened_at < statement_timestamp() - interval '1 year';
  DELETE FROM public.operator_sessions WHERE token_digest IN (
    SELECT token_digest FROM public.operator_sessions WHERE expires_at <= statement_timestamp() LIMIT least(greatest(p_limit, 0), 1000));
  WITH removed AS (
    DELETE FROM public.participant_web_sessions WHERE token_digest IN (
      SELECT token_digest FROM public.participant_web_sessions WHERE expires_at <= statement_timestamp()
      LIMIT least(greatest(p_limit, 0), 1000))
    RETURNING 1
  ) SELECT count(*)::integer FROM removed
$$;

REVOKE EXECUTE ON FUNCTION record_ai_tool_call(text,uuid,text,uuid,text,jsonb,text,text), record_ai_chat_turn(uuid,uuid,text,text,text,jsonb,jsonb,jsonb),
  forget_ai_usage(uuid), forget_closed_ai_usage() FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (61);
