// 정본: [AI 사용 기록](../../../USER-LLM-CANON.md#ai-사용-기록)
// What participants did with AI through this server over the last days: participant MCP tool calls from AI apps, web chat tool calls,
// and web chat exchanges. Read only; rows go after 90 days, with a closed account, or when the participant deletes them.
import 'server-only'
import { db } from '@/shared/server/postgres'
import type { AiActRow, AiCallRow, AiFigures, AiMemberRow, AiToolRow, AiTurnRow } from './contract'

const since = `created_at >= statement_timestamp() - make_interval(days => $1)`

/** Totals, per tool, per member (fifty most active) and the thirty latest exchanges, or one member's exchanges and tool calls. */
export async function aiUsage(days: number, member: string | null) {
  const one = member ? ' AND account_id = $2' : ''
  const args = member ? [days, member] : [days]
  const [figures, tools, members, turns, calls, acts] = await Promise.all([
    db().query<AiFigures>(
      `SELECT (SELECT count(*)::integer FROM ai_chat_turns WHERE ${since}${one}) AS turns,
         (SELECT count(DISTINCT conversation_id)::integer FROM ai_chat_turns WHERE ${since}${one}) AS conversations,
         (SELECT count(*)::integer FROM ai_tool_calls WHERE ${since}${one}) AS calls,
         (SELECT count(DISTINCT account_id)::integer FROM (SELECT account_id FROM ai_chat_turns WHERE ${since}${one}
            UNION SELECT account_id FROM ai_tool_calls WHERE ${since}${one}) used) AS members,
         (SELECT count(*)::integer FROM ai_chat_turns WHERE ${since} AND account_id IS NULL${member ? ' AND false' : ''}) AS "anonymousTurns"`, args),
    db().query<AiToolRow>(
      `SELECT tool, via, count(*)::integer AS calls, (count(*) FILTER (WHERE outcome = 'refused'))::integer AS refused,
         (count(*) FILTER (WHERE outcome = 'failed'))::integer AS failed, count(DISTINCT account_id)::integer AS members
       FROM ai_tool_calls WHERE ${since}${one} GROUP BY tool, via ORDER BY calls DESC, tool, via LIMIT 100`, args),
    db().query<AiMemberRow>(
      `WITH used AS (
         SELECT account_id, 1 AS turn_n, 0 AS call_n, NULL::text AS client_id, created_at FROM ai_chat_turns WHERE account_id IS NOT NULL AND ${since}${one}
         UNION ALL
         SELECT account_id, 0, 1, client_id, created_at FROM ai_tool_calls WHERE account_id IS NOT NULL AND ${since}${one}
       )
       SELECT used.account_id AS "accountId", credential.nickname,
         EXISTS (SELECT 1 FROM operator_accounts operator WHERE operator.account_id = used.account_id) AS operator,
         sum(used.turn_n)::integer AS turns, sum(used.call_n)::integer AS calls,
         coalesce(array_agg(DISTINCT client.client_name) FILTER (WHERE client.client_name IS NOT NULL), '{}') AS apps, max(used.created_at) AS last
       FROM used LEFT JOIN account_credentials credential USING (account_id) LEFT JOIN mcp_clients client ON client.client_id = used.client_id
       GROUP BY used.account_id, credential.nickname ORDER BY sum(used.turn_n) + sum(used.call_n) DESC, max(used.created_at) DESC LIMIT 50`, args),
    db().query<AiTurnRow>(
      `SELECT turn.created_at AS at, turn.account_id AS "accountId", credential.nickname, turn.engine, turn.question, left(turn.answer, 600) AS answer,
         turn.conversation_id AS "conversationId", turn.tools, turn.cards, turn.guard
       FROM ai_chat_turns turn LEFT JOIN account_credentials credential USING (account_id)
       WHERE turn.${since}${member ? ' AND turn.account_id = $2' : ''} ORDER BY turn.created_at DESC LIMIT ${member ? 100 : 30}`, args),
    member ? db().query<AiCallRow>(
      `SELECT tool_call.created_at AS at, tool_call.via, tool_call.tool, client.client_name AS app, tool_call.arguments, tool_call.outcome, tool_call.code
       FROM ai_tool_calls tool_call LEFT JOIN mcp_clients client USING (client_id)
       WHERE tool_call.${since} AND tool_call.account_id = $2 ORDER BY tool_call.created_at DESC LIMIT 100`, args) : Promise.resolve({ rows: [] as AiCallRow[] }),
    // Accepting a mission and sending a photo change the game: their latest fifty calls, whoever made them.
    db().query<AiActRow>(
      `SELECT tool_call.created_at AS at, tool_call.account_id AS "accountId", credential.nickname, tool_call.via, tool_call.tool, client.client_name AS app,
         tool_call.arguments, tool_call.outcome, tool_call.code
       FROM ai_tool_calls tool_call LEFT JOIN mcp_clients client USING (client_id) LEFT JOIN account_credentials credential USING (account_id)
       WHERE tool_call.${since}${member ? ' AND tool_call.account_id = $2' : ''} AND tool_call.tool IN ('accept_mission', 'submit_photo')
       ORDER BY tool_call.created_at DESC LIMIT 50`, args),
  ])
  return { figures: figures.rows[0], tools: tools.rows, members: members.rows, turns: turns.rows, calls: calls.rows, acts: acts.rows }
}
