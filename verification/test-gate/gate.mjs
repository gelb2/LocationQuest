// 정본: [검증 범위](../../PRD.md#검증-범위)
// 테스트 담당의 입력과 출력을 검사한다. 형식에 없는 칸, 빈칸, 빠진 줄이 있으면 1로 끝난다(사용자 지시 2026-12-27).
//   node gate.mjs in <작업 사본>          구현 담당이 낸 입력을 검사한다(합치기 전)
//   node gate.mjs out <결과.json>         결과가 모든 확인할 것과 금지조건에 답했는지 본다. 판정은 원자료의 값에서 다시 셈한다
//   node gate.mjs ship <결과.json> <커밋>  배포해도 되는지 본다
// 사람이 불러서 본다. 배포 스크립트와 저장소 훅에는 잇지 않는다(감독 지시 2026-12-27). 우리 통합본의 결과만 본다.
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, sep } from 'node:path';
import { dataFolder, git } from './data.mjs';
import { cameras, compare, elsewhere, flat, floorChecks, hex, instant, judgeCheck, judgePromise, judgeRow, judgeRuins, kinds, list, maybe, name, number, one, path, places, quote, rows, rowShape, shape, text, units } from './rules.mjs';

const bad = [], no = (at, why) => { bad.push(`${at}: ${why}`); }, folder = dataFolder();
const read = file => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch (error) { no(file, `읽을 수 없음(${error.message.slice(0, 80)})`); return null; } };
const forbidden = JSON.parse(readFileSync(join(import.meta.dirname, 'forbidden.json'), 'utf8'));
let said; const heard = order => { said ??= flat(readFileSync(join(folder, 'orders.txt'), 'utf8')); return said.includes(flat(order)); };

function request(who) {
  const r = read(join(folder, 'in', who + '.json'));
  if (!r) return null;
  shape(no, who, r, { format: v => v === 'lq-test-request/1', worktree: v => v === who, branch: text, commit: hex, changes: list(Boolean), checks: list(Boolean), bakes: list(Boolean, 0), dropped: list(Boolean, 0) });
  const changes = new Set(), used = new Set(), ids = new Set(), covers = [];
  for (const c of rows(r.changes)) {
    const at = `${who}/${c?.id}`;
    shape(no, at, c, { id: name, order: quote, did: text, code: list(Boolean), revert: list(hex), expect: list(Boolean), forbidden: list(v => v in forbidden), mayBreak: list(text) });
    if (changes.has(c?.id)) no(at, '같은 id가 둘');
    changes.add(c?.id);
    if (quote(c?.order) && !heard(c.order)) no(at, `지시 원문이 사용자가 한 말에 없음: "${flat(c.order).slice(0, 40)}"`);
    for (const [i, f] of rows(c?.code).entries()) if (shape(no, `${at}/code[${i}]`, f, { file: path, where: text })) covers.push(f.file);
    for (const [i, e] of rows(c?.expect).entries()) shape(no, `${at}/expect[${i}]`, e, { what: text, before: v => number(v) || text(v), after: v => number(v) || text(v), unit: v => v === null || units.includes(v) });
    for (const h of rows(c?.revert)) if (hex(h) && git('merge-base', '--is-ancestor', h, r.commit) === null) no(at, `되돌릴 커밋 ${h.slice(0, 9)}이 브랜치에 없음`);
    if (c) judgePromise(no, at, c, rows(r.checks));
  }
  for (const c of rows(r.checks)) {
    const at = `${who}/${c?.id}`;
    const right = shape(no, at, c, { id: name, change: v => changes.has(v), kind: one(kinds), on: one(places), url: maybe(text), at: maybe(v => Array.isArray(v) && v.length === 2 && v.every(number)), camera: one(cameras), steps: list(text), pass: v => v && typeof v === 'object' });
    if (ids.has(c?.id)) no(at, '같은 id가 둘');
    ids.add(c?.id); used.add(c?.change);
    if (!right) continue;
    if ('look' in c.pass ? shape(no, `${at}/pass`, c.pass, { look: text }) : shape(no, `${at}/pass`, c.pass, { metric: text, unit: one(units), op: one(Object.keys(compare)), value: number, against: one(['production', 'absolute']) })) judgeCheck(no, at, c);
  }
  for (const c of changes) if (!used.has(c)) no(`${who}/${c}`, '확인할 것이 하나도 없음');
  for (const [i, b] of rows(r.bakes).entries()) shape(no, `${who}/bakes[${i}]`, b, { order: number, command: text, why: text });
  for (const [i, d] of rows(r.dropped).entries()) shape(no, `${who}/dropped[${i}]`, d, { what: text, why: text });
  if (hex(r.commit)) {
    git('fetch', '-q', 'origin');
    const head = git('rev-parse', `origin/${r.branch}`);
    if (head !== r.commit) no(who, `원격 ${r.branch}의 끝 커밋(${head?.slice(0, 9)})과 다름`);
    const files = (git('-c', 'core.quotepath=false', 'diff', '--name-only', `origin/develop...${r.commit}`) ?? '').split('\n').filter(Boolean);
    const left = files.filter(f => !covers.some(c => c === f || (c.endsWith('/') && f.startsWith(c))));
    if (left.length) no(who, `적지 않은 파일 ${left.length}개: ${left.slice(0, 5).join(', ')}`);
  }
  return r;
}

const requests = () => readdirSync(join(folder, 'in')).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
// no-frame-loss에는 기존 관찰 기록과 함께 measure의 빌드.json, 빌드 담당이 확인한 판본.json을 첨부한다.
// 두 파일 옆에서 같은 측정의 자리·건물·주행·Chrome 기록만 읽는다.
async function ruins(at, row, result, evidence) {
  try {
    const attached = name => {
      const paths = row.evidence.filter(path => basename(path).normalize() === name);
      if (paths.length !== 1) throw Error(name + (paths.length ? ' 중복' : ' 누락'));
      const file = evidence(paths[0]);
      if (!file.inside || basename(file.real).normalize() !== name || !file.fresh || !file.json) throw Error(name + ' 증거 확인 불가');
      return file;
    };
    const builds = attached('빌드.json'), versions = attached('판본.json');
    const directory = dirname(builds.real);
    if (dirname(versions.real) !== directory) throw Error('빌드와 판본의 증거 폴더가 다름');
    const load = name => {
      const file = evidence(join(directory, name + '.json'));
      if (!file.exists) return;
      if (!file.inside || dirname(file.real) !== directory || basename(file.real).normalize() !== name + '.json' || !file.fresh || !file.json) throw Error(name + ' 증거 확인 불가');
      return file.json;
    };
    // browser.mjs가 가져올 때 출력 폴더를 준비한다. 이미 있는 자료 폴더에서 읽기만 한다.
    const saved = process.env.RESULTS;
    process.env.RESULTS = directory;
    try {
      const { reviewRuins } = await import('../battle-ruins/compare.mjs');
      judgeRuins(no, at, row, result, builds.json, versions.json, () => reviewRuins(load, result));
    } finally {
      if (saved === undefined) delete process.env.RESULTS;
      else process.env.RESULTS = saved;
    }
  } catch (error) { no(at, '부순 동네 비교 확인 불가 ' + error.message.slice(0, 180)); }
}

async function result(file) {
  const r = read(file);
  if (!r) return null;
  if (!shape(no, '결과', r, { format: v => v === 'lq-test-result/1', commit: hex, production: hex, startedAt: instant, endedAt: instant, rows: list(Boolean), blame: list(Boolean, 0) })) return { r, want: new Map() };
  if (Date.parse(r.endedAt) <= Date.parse(r.startedAt)) no('결과', '끝난 때가 시작보다 앞섬');
  git('fetch', '-q', '--tags', 'origin');
  const tag = git('tag', '-l', 'v1.0.*', '--sort=-v:refname')?.split('\n')[0], live = git('rev-list', '-1', tag ?? '');
  if (r.production !== live) no('결과', `운영판이 가장 새 배포 ${tag}(${live?.slice(0, 9)})이 아님`);
  const want = new Map();
  for (const who of requests()) {
    const asked = request(who);
    if (/^fix\/argos-daeheung/.test(asked?.branch)) continue; // 다른 세션이 스스로 시험하고 병합한다
    for (const c of rows(asked?.checks)) if (!elsewhere(c.id)) want.set(`${who}/${c.id}`, c);
    if (hex(asked?.commit) && git('merge-base', '--is-ancestor', asked.commit, r.commit) === null) no('결과', `${who}의 커밋 ${asked.commit.slice(0, 9)}이 시험한 판에 없음`);
  }
  if (!want.size) no('결과', '입력이 하나도 없음');
  for (const key of Object.keys(forbidden)) want.set(`forbidden/${key}`, { kind: 'rule', on: 'web', pass: { look: forbidden[key] } }); // 금지조건은 낸 입력과 상관없이 매번 모두 답한다
  for (const [key, each] of Object.entries(floorChecks)) want.set(key, each); // 프레임 절대 방어선도 매번 잰다
  const home = realpathSync(folder) + sep + join('runs', r.commit.slice(0, 9)) + sep, began = Date.parse(r.startedAt);
  const evidence = f => {
    const at = isAbsolute(f) ? f : join(folder, f);
    if (!existsSync(at) || !statSync(at).size) return { exists: false };
    const real = realpathSync(at);
    let json; if (real.endsWith('.json')) try { json = JSON.parse(readFileSync(real, 'utf8')); } catch {}
    return { exists: true, real, inside: real.startsWith(home), fresh: statSync(real).mtimeMs >= began, json };
  };
  const seen = new Set();
  for (const row of rows(r.rows)) {
    const at = `결과 ${row?.check}`, check = want.get(row?.check);
    if (!shape(no, at, row, rowShape)) continue;
    if (seen.has(row.check)) no(at, '같은 줄이 둘');
    seen.add(row.check);
    if (!check) no(at, '입력에 없는 확인'); else {
      judgeRow(no, at, row, check, evidence);
      if (row.check === 'forbidden/no-frame-loss' && row.verdict !== 'not-run') await ruins(at, row, r, evidence);
    }
  }
  for (const key of want.keys()) if (!seen.has(key)) no('결과', `답이 빠진 확인 ${key}`);
  for (const [i, b] of rows(r.blame).entries()) shape(no, `blame[${i}]`, b, { check: v => seen.has(v), owner: text, commit: hex });
  return { r, want };
}

async function ship(file, commit) {
  const judged = await result(file);
  if (!judged) return;
  if (judged.r.commit !== commit) no('배포', '시험한 커밋과 올릴 커밋이 다름');
  for (const row of rows(judged.r.rows)) if (row.verdict === 'fail') no('배포', `실패 ${row.check}`);
    else if (row.verdict === 'not-run') { if (judged.want.get(row.check)?.unmeasured) console.log(`안 잼: ${row.check} (${row.why})`); else if (judged.want.get(row.check)?.on === 'ios-device' && !(row.check in floorChecks)) console.log(`기기에서 확인 안 됨: ${row.check} (${row.why})`); else no('배포', `안 잰 확인 ${row.check}`); }
}
const [mode, what, commit] = process.argv.slice(2);
if (mode === 'in' && what) request(what);
else if (mode === 'out' && what) await result(what);
else if (mode === 'ship' && what && hex(commit)) await ship(what, commit);
else { console.error('사용: gate.mjs in <작업 사본> | out <결과.json> | ship <결과.json> <커밋 40자>'); process.exit(2); }
for (const b of bad.slice(0, 40)) console.log('거절', b);
if (bad.length > 40) console.log(`… 모두 ${bad.length}건`);
console.log(bad.length ? `거절 ${bad.length}건` : '통과');
process.exit(bad.length ? 1 : 0);
