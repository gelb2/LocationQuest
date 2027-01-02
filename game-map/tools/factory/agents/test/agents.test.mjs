// node --test game-map/tools/factory/agents/test/
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

process.env.LQ_AGENTS_OUT = mkdtempSync(join(tmpdir(), 'lq-agents-test-'));
const { argsFor, CallError, callClaude, readCalls } = await import('../lib/claude.mjs');
const { sectionOf, loadDoc, sha256 } = await import('../lib/docs.mjs');
const { gate, notUsedProblem, REQUIRED } = await import('../lib/ledger.mjs');
const { decide, duplicateOf, writeJudgement, judgementRow } = await import('../lib/records.mjs');
const { rankOf } = await import('../lib/subject.mjs');
const { JUDGE_ITEMS, RUBRIC_IDS } = await import('../lib/schemas.mjs');
const { plainWall, oneFloorShort } = await import('../lib/traps.mjs');
const config = (await import('node:fs')).readFileSync(new URL('../config.json', import.meta.url), 'utf8');
const cfg = JSON.parse(config);

test('명령 모양이 설계 10.4와 같다: 읽기 도구만, 프롬프트 없음, 세션 저장 없음', () => {
  const args = argsFor({ model: 'opus', schema: { type: 'object' }, tools: ['Read'] });
  assert.deepEqual(args.slice(0, 5), ['-p', '--model', 'opus', '--output-format', 'json']);
  for (const flag of ['--json-schema', '--tools', '--allowedTools', '--permission-prompts', '--strict-mcp-config', '--setting-sources', '--no-session-persistence']) assert.ok(args.includes(flag), flag);
  assert.equal(args[args.indexOf('--tools') + 1], 'Read');
  assert.equal(args[args.indexOf('--permission-prompts') + 1], 'none');
  assert.ok(!args.some(a => /Bash|Write|Edit|dangerously/.test(a)));
});

test('설정 파일: 만들기는 sonnet, 판정은 opus, 도구는 읽기만(찾기만 검색)', () => {
  assert.equal(cfg.models['make-settings'], 'sonnet'); assert.equal(cfg.models['make-model'], 'sonnet'); assert.equal(cfg.models.judge, 'opus');
  for (const role of ['make-settings', 'make-model', 'judge']) assert.deepEqual(cfg.tools[role], ['Read']);
  assert.deepEqual(cfg.tools.find, ['WebSearch', 'WebFetch']);
});

test('지시문에 넣는 문서가 모두 파일에서 읽힌다', async () => {
  for (const [group, specs] of Object.entries(cfg.docs)) for (const spec of specs) { const doc = loadDoc(spec); assert.ok(doc.bytes > 50, `${group} ${spec.name}`); assert.equal(doc.sha256, sha256(doc.text)); }
});

test('절 뽑기: 같은 단계 다음 제목 앞에서 끊는다', () => {
  const text = '# A\n## 1\nx\n### 1.1\ny\n## 2\nz';
  assert.equal(sectionOf(text, '## 1'), '## 1\nx\n### 1.1\ny');
  assert.equal(sectionOf(text, '### 1.1'), '### 1.1\ny');
  assert.throws(() => sectionOf(text, '## 9'));
});

const full = () => REQUIRED.map(source => ({ source, files: ['f'], rowsSearched: 5, read: { a: 1 }, compared: { b: 2 }, used: '쓴다 12.1m 높이를 벽에' }));
test('장부: 모두 쓴다면 통과', () => assert.equal(gate({ sources: full() }).ok, true));
test('장부: 줄이 빠지면 빈칸, 읽는 중 사진도 빈칸', () => {
  const rows = full().filter(r => r.source !== 'osm');
  const result = gate({ sources: rows });
  assert.equal(result.ok, false); assert.equal(result.blanks, 1); assert.equal(result.orders[0].source, 'osm'); assert.equal(result.orders[0].to, 'facts');
  const photos = full().map(r => r.source === 'photos' ? { ...r, photos: [{ id: 'p', status: 'pending' }] } : r);
  assert.equal(gate({ sources: photos }).blanks, 1);
});
test('장부: 참고할 데이터 없음(행 0) 외의 안 쓴 이유는 반려', () => {
  const rec = { source: 'shops', rowsSearched: 40, read: {}, compared: { 높이: 12.1 }, notUsed: '비슷한 자료가 있어 쓰지 않는다. 높이 12.1m와 33.4m가 달라서 이 자료는 뺀다' };
  assert.match(notUsedProblem(rec), /외의 이유/);
  const ok = { ...rec, notUsed: '건물 점에서 35m 안 가게 0곳(조회 반경 35m, 서울 가게 84,000행 가운데 구역 상자 안 12행 검사). 용도는 vworld에서 받는다' };
  assert.equal(notUsedProblem(ok), null);
  assert.match(notUsedProblem({ ...rec, notUsed: '불필요' }), /형식 위반/);
  const rows = full().map(r => r.source === 'shops' ? rec : r);
  assert.equal(gate({ sources: rows }).rejected, 1);
});

const goodJudge = () => ({ verdict: 'pass', sameBuilding: { ok: true, cues: ['간판', '길 모양'], seen: '경희대 정문', sightFirst: true }, items: JUDGE_ITEMS.map(item => ({ item, ok: true, photo: `사진 ${item}`, ours: `화면 ${item}`, change: '' })) });
test('판정: 프로그램이 다시 센다. 판정자가 pass라 해도 항목이 틀리면 fail', () => {
  assert.equal(decide(goodJudge()).verdict, 'pass');
  const bad = goodJudge(); bad.items[3].ok = false;
  assert.equal(decide(bad).verdict, 'fail');
  const lie = goodJudge(); lie.sameBuilding = { ok: false, cues: ['간판'], seen: '옆 건물', sightFirst: false };
  assert.equal(decide(lie).verdict, 'fail'); assert.ok(decide(lie).reasons.length >= 2);
  const missing = goodJudge(); missing.items.pop();
  assert.match(decide(missing).reasons[0], /항목 빠짐/);
});

test('판정 기록: 다른 건물에 같은 그림이나 같은 관찰문이 있으면 무효, 만든 호출과 같은 판정 호출도 무효', () => {
  const a = { landmark: 'a', images: { photo: { sha256: 'x' }, ours: { sha256: 'y' } }, items: [{ photo: '첨탑이 두 개 보이는 고딕 석조 정면', ours: '평평한 상자 모양 지붕에 첨탑이 없음' }] };
  writeJudgement({ ...a, comparison: '1', maker: 'm1', judge: 'j1', verdict: 'fail' });
  assert.throws(() => writeJudgement({ ...a, landmark: 'b', comparison: '2', maker: 'm2', judge: 'j2', verdict: 'fail' }), /무효/);
  assert.throws(() => writeJudgement({ landmark: 'c', images: {}, items: [], comparison: '3', maker: 'same', judge: 'same' }), /번호가 같다/);
  writeJudgement({ landmark: 'a', images: { photo: { sha256: 'x' }, ours: { sha256: 'y2' } }, items: [], comparison: '4', maker: 'm3', judge: 'j3', verdict: 'fail' });
  assert.equal(duplicateOf({ landmark: 'a', images: { photo: { sha256: 'x' } }, items: [] }, [{ landmark: 'a', images: { photo: { sha256: 'x' } } }]), null);
});

test('틀린 그림: 민무늬 벽은 창·장식·간판이 없고, 한 층 모자란 건물은 층과 높이가 줄어든다', () => {
  const base = { v: 1, facts: { floors: 6, heightM: 24 }, facade: { preset: 'office-grid', finish: 'stone', window: 'arch' }, signs: [{ text: 'A' }] };
  const plain = plainWall(base);
  assert.equal(plain.facade.window, 'none'); assert.deepEqual(plain.signs, []); assert.equal(plain.trims.columns, 0);
  const short = oneFloorShort(base, {});
  assert.equal(short.facts.floors, 5); assert.equal(short.facts.heightM, 20);
});

test('호출: 허락이 없거나 예산을 넘으면 claude를 부르지 않고 던진다', async t => {
  const before = { PATH: process.env.PATH, LQ_FACTORY_ALLOW_CLAUDE: process.env.LQ_FACTORY_ALLOW_CLAUDE };
  t.after(() => { for (const [key, value] of Object.entries(before)) if (value === undefined) delete process.env[key]; else process.env[key] = value; });
  process.env.PATH = ''; // 거절이 깨져도 실제 claude는 실행되지 않는다
  delete process.env.LQ_FACTORY_ALLOW_CLAUDE;
  mkdirSync(process.env.LQ_AGENTS_OUT, { recursive: true });
  const line = { event: 'start', call: 'x', role: 'judge', at: new Date().toISOString(), budget: 't' };
  writeFileSync(join(process.env.LQ_AGENTS_OUT, 'calls.jsonl'), JSON.stringify(line) + '\n');
  const call = () => callClaude({ role: 'judge', model: 'opus', schema: {}, tools: ['Read'], prompt: 'x', cwd: tmpdir(), limits: cfg.limits, budget: { tag: 't', max: 1 } });
  const refused = kind => error => error instanceof CallError && error.kind === kind;
  await assert.rejects(call, refused('disabled'));
  process.env.LQ_FACTORY_ALLOW_CLAUDE = '1';
  await assert.rejects(call, refused('budget'));
  assert.equal(readCalls().length, 1);
});

test('순위: 필드가 없으면 명소는 1, 주요는 2. 1·2·3은 그대로', () => {
  assert.equal(rankOf({ class: '명소' }), 1); assert.equal(rankOf({ class: '주요' }), 2);
  assert.equal(rankOf({ rank: 3, class: '명소' }), 3); assert.equal(rankOf({ 순위: 2, class: '명소' }), 2);
});

test('판정 기록: 항목 id는 audit rubric.json의 아홉 id, 사진·우리 화면·광주 그림을 따로 적는다', async () => {
  const rubric = JSON.parse((await import('node:fs')).readFileSync((await import('../lib/paths.mjs')).locate('game-map/tools/factory/audit/rubric.json').path, 'utf8'));
  assert.deepEqual(RUBRIC_IDS, rubric.items.map(i => i.id));
  const compare = { compare: { file: `${process.env.LQ_AGENTS_OUT}/c.jpg` }, photo: { file: `${process.env.LQ_AGENTS_OUT}/p.jpg`, sha256: 'p' }, ours: { file: `${process.env.LQ_AGENTS_OUT}/o.jpg`, sha256: 'o' } };
  const out = goodJudge(), row = judgementRow({ landmark: 'x', zone: 'z', compare, settings: 's', maker: 'm', judge: 'j', output: out, decided: decide(out) });
  assert.equal(row.items[0].id, 'identity'); assert.equal(row.items[0].pass, true); assert.match(row.items[0].observed, /사진: .* \/ 화면: /);
  assert.equal(row.photoFile, 'cache:factory/agents/p.jpg'); assert.equal(row.oursFile, 'cache:factory/agents/o.jpg'); assert.equal(row.rivalFile, null); assert.equal(row.kind, 'real');
});

test('기존 모형(22절): 건물키나 이름이 같으면 같은 건물, 틀린 항목이 절반을 넘을 때만 새로', async () => {
  const { findExisting, verdictFrom } = await import('../lib/existing.mjs');
  const inventory = { items: [{ names: ['평화의전당 모형'], keys: ['osm/way/1'] }, { names: ['다른 건물'], keys: ['gis_buildings/11230000000001'] }] };
  assert.equal(findExisting(inventory, { name: '평화의 전당', keys: ['way/1'], names: {} }, { key: 'gis_buildings/11230000232350' }).length, 1);
  assert.equal(findExisting(inventory, { name: '없는 건물', keys: ['way/9'], names: {} }, { key: 'gis_buildings/9' }).length, 0);
  const ok = goodJudge();
  assert.equal(verdictFrom(ok).verdict, '그대로');
  const some = goodJudge(); some.items[1].ok = false; some.items[2].ok = false;
  assert.equal(verdictFrom(some).verdict, '고쳐서');
  const most = goodJudge(); for (let i = 0; i < 6; i++) most.items[i].ok = false;
  assert.equal(verdictFrom(most).verdict, '새로');
});
