// 테스트 담당의 입력(lq-test-request/1)과 출력(lq-test-result/1)의 형식. 파일과 git을 읽지 않는 셈만 둔다.
import { judgeMac, macVerdict } from './mac.mjs';
import { median } from './middle.mjs';
import { judgeScaled } from './scale.mjs';
import { verdictOf } from './verdict.mjs';

export { median };

export const kinds = ['unit', 'picture', 'frame', 'memory', 'network', 'sound', 'cheat'], places = ['node', 'web', 'tauri', 'ios-mac', 'ios-device', 'ios-sim', 'android'];
export const cameras = ['top', 'default', 'any'], units = ['ms', 'MB', '장', '개', 'm', '초', '%'];
/** 프레임 절대 방어선(사용자 지시 2026-12-28). 휴대폰과 태블릿은 40, 맥과 윈도는 60이다. [정본](../../design/RENDERING-STRATEGY-CANON.md#프레임-절대-방어선) */
export const floorOf = on => ['ios-device', 'ios-sim', 'android'].includes(on) ? 40 : 60;
/** 판마다 답하는 기기. 아이폰과 아이패드는 시뮬레이터에서 재어 기기 값으로 바꾼다. 갤럭시는 "야 갤럭시 측정 하지 말라고"(사용자 지시)에 따라 재지 않고, 안 잼으로 적어도 배포를 막지 않는다. 도심에는 강이 없으므로 한강 옆에서 달린 아이폰 회차도 하나 있어야 한다. 치트빌드에서 모든 시점, 단추, 무기를 쓰는 동안 가장 느린 구간의 값이다. */
export const floorChecks = Object.fromEntries([['iphone', 'ios-sim'], ['iphone-river', 'ios-sim'], ['ipad', 'ios-sim'], ['galaxy', 'android'], ['desktop', 'tauri']].map(([id, on]) =>
  [`floor/${id}`, { kind: 'frame', on, ...on === 'ios-sim' && { scaled: true }, ...on === 'tauri' && { direct: true }, ...id === 'galaxy' && { unmeasured: true }, pass: { metric: '치트빌드 극단시험에서 가장 느린 구간의 초당 장수', unit: '장', op: '>=', value: floorOf(on), against: 'absolute' } }]));
export const compare = { '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '==': (a, b) => a === b };
export const hex = v => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v), number = Number.isFinite;
export const name = v => typeof v === 'string' && /^[a-z0-9-]{3,48}$/.test(v);
export const text = v => typeof v === 'string' && v.trim().length > 3 && v.length <= 400 && !/[\w.+-]+@[\w-]+\.\w{2,}/.test(v);
export const list = (each, least = 1) => v => Array.isArray(v) && v.length >= least && v.every(each);
export const one = choices => v => choices.includes(v), maybe = each => v => v === null || each(v);
export const flat = v => v.replace(/\s+/g, ' ').trim();
export const quote = v => typeof v === 'string' && flat(v).length >= 8 && v.length <= 2000;
export const path = v => typeof v === 'string' && v.length > 1 && !v.startsWith('/') && !v.includes('..') && (!v.endsWith('/') || v.startsWith('game-map/public/'));
export const instant = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v));
export const rows = v => Array.isArray(v) ? v : [];
const near = (a, b) => Math.abs(a - b) <= Math.max(.006, Math.abs(b) * 1e-3);

/** 칸 이름과 조건이 정확히 맞아야 한다. 없는 칸과 모르는 칸 모두 거절한다. */
export function shape(no, at, v, want) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) { no(at, '묶음이 아님'); return false; }
  let right = true;
  for (const key of Object.keys(v)) if (!(key in want)) { no(at, `모르는 칸 "${key}"`); right = false; }
  for (const [key, holds] of Object.entries(want)) if (!(key in v)) { no(at, `빠진 칸 "${key}"`); right = false; } else if (!holds(v[key])) { no(at, `"${key}" 값이 형식과 다름`); right = false; }
  return right;
}

/** 확인 하나가 헐거운 통과 조건이나 재지 못하는 조건을 내지 않았는지 본다. */
export function judgeCheck(no, at, c) {
  const { pass, kind, on } = c, floor = floorOf(on);
  if (on === 'node' && kind !== 'unit') no(at, 'node에서는 유닛테스트만 돈다');
  if (c.url && (!c.url.startsWith('/') || /workers\.dev|vercel\.app/.test(c.url))) no(at, '주소는 /로 시작하는 자리만 적는다(운영 주소 금지)');
  if (!pass) return;
  if ('look' in pass) {
    if (['frame', 'memory', 'unit', 'network'].includes(kind)) no(at, '프레임, 메모리, 유닛테스트, 요청은 값으로만 판정함');
    if (flat(pass.look).length < 12) no(at, '무엇이 어떻게 보여야 하는지 모자람');
    return;
  }
  const { against, op, unit, value, metric } = pass, rate = unit === '장' && metric.includes('초당');
  // 운영판에 없는 새 화면은 기기의 방어선으로 묻는다(맥과 윈도 60장, 휴대폰 40장). 가장 긴 한 장만 50ms까지 받는다.
  if (against === 'absolute' && kind === 'frame' && !(rate ? op === '>=' && value >= floor : unit === 'ms' ? op !== '>=' && value <= (/가장 긴/.test(metric) ? 50 : floor === 60 ? 16.8 : 1000 / floor) : value === 0)) no(at, `운영판과 견주지 않는 프레임 조건은 ${floor}장보다 헐거울 수 없음`);
  if (against === 'production') {
    // 운영판보다 0.5ms, 20MB 넘게 나빠지는 조건은 처음부터 받지 않는다. 튀는 장도 같다.
    if (unit === 'ms' && !(op !== '>=' && value <= .5)) no(at, '운영판보다 0.5ms 넘게 느려지는 것을 통과로 둠');
    if (unit === 'MB' && !(op !== '>=' && value <= 20)) no(at, '운영판보다 20MB 넘게 느는 것을 통과로 둠');
    if (rate && !(op === '>=' && value >= -1)) no(at, '운영판보다 초당 장수가 1장 넘게 주는 것을 통과로 둠');
  }
}

/** 좋아진다고 적은 값(`expect`)이 확인으로 이어지는지 본다. 약속의 절반도 묻지 않는 조건은 받지 않는다. */
export function judgePromise(no, at, change, checks) {
  const mine = checks.filter(c => c?.change === change.id);
  if (mine.length && mine.every(c => c.on === 'ios-device')) no(at, '아이폰과 아이패드 기기에서만 확인할 수 있게 적음');
  for (const [i, e] of rows(change.expect).entries()) {
    if (!number(e?.before) || !number(e?.after) || !(e?.unit === 'ms' || e?.unit === '장' && e.what.includes('초당')) || /Node|노드|떼어 잰/.test(e.what)) continue;
    const gain = e.after - e.before, asks = mine.some(({ pass }) => pass && pass.unit === e.unit && number(pass.value)
      && (pass.against === 'production' ? (gain < 0 ? pass.value <= Math.min(0, gain / 2) : pass.value >= Math.max(0, gain / 2)) : (gain < 0 ? pass.value <= (e.before + e.after) / 2 : pass.value >= (e.before + e.after) / 2)));
    if (!asks) no(`${at}/expect[${i}]`, `${e.before} → ${e.after}${e.unit}로 좋아진다고 적고 그만큼을 묻는 확인이 없음`);
  }
}

/** 배포를 막는 줄. 실패와 안 잰 확인은 막고, 재지 않기로 한 갤럭시만 지나간다. */
export function judgeShip(no, row, check) {
  if (row.verdict === 'fail') no('배포', `실패 ${row.check}`);
  else if (row.verdict === 'not-run') { if (check?.unmeasured) console.log(`안 잼: ${row.check} (${row.why})`); else no('배포', `안 잰 확인 ${row.check}`); }
}

export const rowShape = { check: text, verdict: one(['pass', 'fail', 'not-run']), value: maybe(number), production: maybe(number), runs: list(number, 0), productionRuns: list(number, 0), evidence: list(text, 0), why: v => typeof v === 'string' && v.length <= 400 };
/** 방어선 회차의 판정을 원자료의 구간별 값에서 다시 셈한다. 원자료가 적은 `pass` 는 쓰지 않는다. 셈할 수 없는 자료면 undefined 다. */
function recount(id, check, raw) {
  try {
    return check.direct ? macVerdict(raw.direct.rounds) : verdictOf(id.replace('floor/', '').replace(/-river$/, ''), raw.scaled.rounds, raw.parts, { river: id.endsWith('-river'), redraw: raw.scaled.redraw });
  } catch { return undefined; }
}
/** 결과 한 줄. `evidence`는 증거 파일을 읽는 함수({ inside, fresh, json })다. 값에서 판정을 다시 셈해 견준다. */
export function judgeRow(no, at, row, check, evidence) {
  if (row.verdict === 'not-run') { if (!text(row.why)) no(at, '안 잰 까닭이 없음'); if (row.value !== null || row.runs.length) no(at, '안 쟀다면서 값이 있음'); return; }
  if (!row.evidence.length) no(at, '증거 파일이 없음');
  const files = row.evidence.map(evidence);
  for (const [i, f] of files.entries()) if (!f.exists) no(at, `증거 파일이 없음 ${row.evidence[i]}`); else if (!f.inside) no(at, `이 판의 원자료 폴더 밖에 있는 증거 ${row.evidence[i]}`); else if (!f.fresh) no(at, `시험하기 전에 만든 증거 ${row.evidence[i]}`);
  if (row.verdict === 'fail' && !text(row.why)) no(at, '실패한 까닭이 없음');
  if (!files.some(f => f.json?.check === row.check)) { no(at, '대본이 적은 원자료(.json)가 없음'); return; }
  const raw = files.find(f => f.json?.check === row.check).json;
  if (raw.verdict !== row.verdict) no(at, '원자료의 판정과 다름');
  if (!check.pass.metric) {
    if (check.kind === 'picture' && !row.evidence.some(f => /\.(jpe?g|png)$/.test(f))) no(at, '사진이 없음');
    if (!text(raw.seen)) no(at, '사진이나 화면에서 본 것이 적혀 있지 않음');
    return;
  }
  const production = check.pass.against === 'production';
  if (!number(row.value) || (production && !number(row.production))) { no(at, '값이 없음'); return; }
  if (!row.runs.length) no(at, '잰 값이 하나도 없음');
  if (['frame', 'memory'].includes(check.kind) && (row.runs.length < 4 || (production && row.productionRuns.length < 4))) no(at, '네 번 이상 재지 않음');
  if (JSON.stringify([raw.runs, raw.productionRuns]) !== JSON.stringify([row.runs, row.productionRuns])) no(at, '원자료에서 잰 값과 다름');
  if (!near(row.value, median(row.runs))) no(at, '값이 여러 번 잰 값의 가운데가 아님');
  if (production && !near(row.production, median(row.productionRuns))) no(at, '운영판 값이 여러 번 잰 값의 가운데가 아님');
  const floors = check.scaled || check.direct, again = floors ? recount(row.check, check, raw) : undefined;
  // 초당 장수가 넉넉해도 빠짐없이 잰 회차가 예산을 넘겼으면 실패가 맞다. 못 잰 칸은 실패의 근거로 쓰지 않는다.
  const spent = again && !again.pass && !again.missing.length;
  const right = !spent && compare[check.pass.op](production ? row.value - row.production : row.value, check.pass.value) ? 'pass' : 'fail';
  if (right !== row.verdict) no(at, `판정이 값과 다름(값으로는 ${right})`);
  if (!floors) return;
  if (row.verdict === 'pass' && !again?.pass) no(at, '구간별 값에서 다시 셈하면 합격이 아님');
  if ('pass' in raw && raw.pass !== (raw.verdict === 'pass')) no(at, '원자료의 pass와 verdict가 서로 다름');
  try {
    if (check.scaled) judgeScaled(no, at, row, raw);
    if (check.direct) judgeMac(no, at, row, raw);
  } catch { no(at, '원자료의 구간이나 항목이 형식과 달라 다시 셈할 수 없음'); }
}

/** 판본.json의 a·b에는 각각 빌드에 쓴 commit과 folders.mjs가 구한 assets를 적는다.
 * 판본은 결과의 두 커밋과, 전투 파일 해시는 같은 측정의 빌드.json과 대조한다. */
export function judgeRuins(no, at, row, result, builds, versions, review) {
  for (const [side, field] of [['a', 'production'], ['b', 'commit']]) {
    const version = versions?.[side], assets = builds?.[side]?.assets;
    if (!hex(version?.commit) || version.commit !== result[field]) return no(at, '부순 동네 ' + side + '판 커밋이 결과와 다름');
    if (typeof assets !== 'string' || !/^[0-9a-f]{64}$/.test(assets) || version.assets !== assets) return no(at, '부순 동네 ' + side + '판 전투 파일 해시가 빌드와 다름');
  }
  if (builds.a.assets === builds.b.assets) return no(at, '부순 동네 두 판의 전투 입력이 같음');
  // 128채에서 2ms 개선했는지는 비교표에 남긴다. no-frame-loss가 묻는 것은 0.5ms 초과다.
  for (const { place, n, mode, metric, production, candidate, label } of review()) {
    if (label === '퇴행' && row.verdict === 'pass') no(at, `${place} ${n}채 ${mode} ${metric} ${production} → ${candidate}, 0.5ms 초과`);
  }
}
