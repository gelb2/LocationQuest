// 이 맥에 설치된 Claude Code를 사용자 로그인으로 부른다(설계 10.4). 외부 LLM API와 API 키는 쓰지 않는다.
//   env -u ANTHROPIC_API_KEY claude -p --model <config> --output-format json --json-schema '<형식>' --tools "Read" --allowedTools "Read"
//     --permission-prompts none --strict-mcp-config --setting-sources project --no-session-persistence < 지시문
// 호출마다 OUT/calls.jsonl에 한 줄을 남긴다: 번호, 역할, 모델, 걸린 시간, 지시문 해시, 지시문에 넣은 문서와 파일의 이름과 해시.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from './docs.mjs';
import { OUT } from './paths.mjs';

export class CallError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.kind = kind; Object.assign(this, extra); }
}

export const CALLS = () => join(OUT, 'calls.jsonl');
const SLOTS = () => join(OUT, 'slots');

/** 시작한 호출(event=start)만 센다. 끝난 줄(event=end)은 같은 번호에 결과를 더한다. */
export function readCalls({ all = false } = {}) {
  const rows = existsSync(CALLS()) ? readFileSync(CALLS(), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
  return all ? rows : rows.filter(row => row.event !== 'end');
}

/** 명령 인자. 역할의 도구는 config.tools에서 온다. 읽기·검색 도구만 준다. */
export function argsFor({ model, schema, tools }) {
  const list = tools.join(',');
  return ['-p', '--model', model, '--output-format', 'json', '--json-schema', JSON.stringify(schema), '--tools', list, '--allowedTools', list,
    '--permission-prompts', 'none', '--strict-mcp-config', '--setting-sources', 'project', '--no-session-persistence'];
}

function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }

/** 동시에 도는 호출이 `max`개를 넘지 않게 칸을 잡는다(프로세스가 달라도 같은 칸을 센다). 죽은 칸은 가져간다. */
async function takeSlot(max) {
  mkdirSync(SLOTS(), { recursive: true });
  for (;;) {
    for (let i = 1; i <= max; i++) {
      const dir = join(SLOTS(), `claude.${i}`);
      try { mkdirSync(dir); writeFileSync(join(dir, 'pid'), String(process.pid)); return () => rmSync(dir, { recursive: true, force: true }); } catch {
        const pid = Number(readFileSync(join(dir, 'pid'), 'utf8').trim() || 0);
        if (!existsSync(join(dir, 'pid')) || (pid && !alive(pid))) rmSync(dir, { recursive: true, force: true });
      }
    }
    await new Promise(done => setTimeout(done, 1500));
  }
}

const LIMIT = /usage limit|limit reached|rate.?limit|too many requests|overloaded|quota|529|429/i;

/**
 * 호출 하나. `budget`은 {tag, max}이고 같은 tag를 가진 기록의 수가 max에 닿으면 부르지 않고 던진다.
 * 반환: {id, output(구조화 출력), meta}. 오류: CallError(kind: budget | window | timeout | usage-limit | failed | format).
 */
export async function callClaude({ role, model, schema, tools, prompt, cwd, limits, budget, label, docs = [], files = [], context = {} }) {
  if (process.env.LQ_FACTORY_ALLOW_CLAUDE !== '1')
    throw new CallError('disabled', '자동 Claude 호출을 사용하지 않습니다.');
  const release = await takeSlot(limits.agents);
  const id = randomUUID(), began = Date.now();
  const record = { call: id, role, model, label, at: new Date().toISOString(), budget: budget?.tag ?? null, promptSha256: sha256(prompt), promptBytes: Buffer.byteLength(prompt), docs, files, ...context };
  const env = { ...process.env }; delete env.ANTHROPIC_API_KEY;
  mkdirSync(cwd, { recursive: true });
  // 호출을 시작하기 전에 줄을 적어 두면 중간에 죽어도 쓴 횟수에 센다. 검사와 기록은 한 번에 하나씩(잠금 폴더).
  const lock = join(OUT, 'budget.lock');
  mkdirSync(OUT, { recursive: true });
  for (let i = 0; ; i++) { try { mkdirSync(lock); break; } catch { if (i > 200) rmSync(lock, { recursive: true, force: true }); await new Promise(done => setTimeout(done, 50)); } }
  try {
  const calls = readCalls();
  if (budget && calls.filter(c => budget.tag === '*' || c.budget === budget.tag).length >= budget.max) throw new CallError('budget', `시험 호출 ${budget.max}번을 다 썼다`);
  const windowMs = limits.windowHours * 3600e3, recent = calls.filter(c => Date.parse(c.at) > Date.now() - windowMs);
  if (recent.length >= limits.agentCallsPerWindow) throw new CallError('window', `${limits.windowHours}시간에 ${limits.agentCallsPerWindow}번을 다 썼다`, { resumeAt: new Date(Date.parse(recent[0].at) + windowMs).toISOString() });
  appendFileSync(CALLS(), JSON.stringify({ event: 'start', ...record }) + '\n');
  } catch (error) { release(); throw error; } finally { rmSync(lock, { recursive: true, force: true }); }
  const line = (extra) => appendFileSync(CALLS(), JSON.stringify({ event: 'end', call: id, role, at: new Date().toISOString(), ...extra }) + '\n');
  try {
    const child = spawn('claude', argsFor({ model, schema, tools }), { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '', timedOut = false;
    child.stdout.on('data', d => out += d); child.stderr.on('data', d => err += d);
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 5000); }, limits.agentMinutes * 60e3);
    child.stdin.on('error', () => {});
    child.stdin.end(prompt);
    const code = await new Promise(done => { child.on('close', done); child.on('error', () => done(-1)); });
    clearTimeout(timer);
    const ms = Date.now() - began;
    if (timedOut) { line({ ms, ok: false, error: 'timeout' }); throw new CallError('timeout', `${limits.agentMinutes}분을 넘겨 종료했다`); }
    let result;
    try { result = JSON.parse(out); } catch { /* 아래에서 처리 */ }
    const text = `${result?.result ?? ''} ${err} ${out.slice(0, 400)}`;
    if (!result || result.is_error || code !== 0) {
      const usage = LIMIT.test(text);
      line({ ms, ok: false, error: usage ? 'usage-limit' : 'failed', exit: code, detail: text.slice(0, 300) });
      throw new CallError(usage ? 'usage-limit' : 'failed', text.slice(0, 300), usage ? { resumeAt: new Date(Date.now() + limits.usageLimitWaitMinutes * 60e3).toISOString() } : {});
    }
    const output = result.structured_output ?? (() => { try { return JSON.parse(result.result); } catch { return null; } })();
    if (!output || typeof output !== 'object') { line({ ms, ok: false, error: 'format', detail: String(result.result).slice(0, 300) }); throw new CallError('format', '구조화 출력이 없다'); }
    const usage = result.usage ?? {};
    line({ ms, ok: true, costUsd: result.total_cost_usd ?? null, turns: result.num_turns ?? null, tokens: { in: usage.input_tokens, out: usage.output_tokens, cacheRead: usage.cache_read_input_tokens, cacheWrite: usage.cache_creation_input_tokens } });
    return { id, output, ms };
  } finally { release(); }
}

export function listSlotsAlive() {
  return existsSync(SLOTS()) ? readdirSync(SLOTS()) : [];
}
