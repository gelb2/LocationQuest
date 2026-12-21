// Claude Code(구독, claude -p) 호출 한 곳. API 키는 쓰지 않는다(callClaude가 ANTHROPIC_API_KEY를 뺀다). 동시에 4개까지, 호출마다 agents/calls.jsonl에 기록.
// 한도에 걸리면(usage-limit·window) 풀릴 때까지 쉬었다가 같은 호출을 다시 한다. 호출이 형식을 못 지키면(format·failed) 두 번까지 다시 한다.
import { callClaude, CallError, readCalls } from '../agents/lib/claude.mjs';
import { LOOKS, sleep } from './lib.mjs';

export const LIMITS = { agents: 4, agentCallsPerWindow: 1e6, windowHours: 5, agentMinutes: 14, usageLimitWaitMinutes: 30 };
export const MODELS = { read: process.env.LQ_LOOKS_READ_MODEL ?? 'sonnet', compare: process.env.LQ_LOOKS_COMPARE_MODEL ?? 'opus', web: 'sonnet' };
let made = 0;
export const callsMade = () => made;
export const callsLogged = () => readCalls().filter(c => String(c.label ?? '').startsWith('looks:')).length;

export async function ask({ role, schema, tools, prompt, label, deps = {} }) {
  const run = deps.callClaude ?? callClaude;
  for (let attempt = 0; ; attempt++) {
    try { made++; const { output } = await run({ role: 'looks-' + role, model: MODELS[role] ?? 'sonnet', schema, tools, prompt, cwd: LOOKS, limits: LIMITS, label: 'looks:' + label }); return output; }
    catch (error) {
      if (!(error instanceof CallError) && error?.kind === undefined) throw error;
      if (['usage-limit', 'window'].includes(error.kind)) { const wait = Math.max(60e3, Date.parse(error.resumeAt ?? '') - Date.now() || LIMITS.usageLimitWaitMinutes * 60e3); console.error(`[한도] ${Math.round(wait / 60e3)}분 쉰다: ${error.message.slice(0, 80)}`); await (deps.sleep ?? sleep)(wait); continue; }
      if (attempt < 2 && ['format', 'failed', 'timeout'].includes(error.kind)) continue;
      throw error;
    }
  }
}
