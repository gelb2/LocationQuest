#!/usr/bin/env node
// 명소 제작·판정 에이전트 실행기(설계 10.4~10.6, 20절 7번, 21절).
//   node cli.mjs lap     --zone <구역> --id <명소> [--max-calls N] [--tag 시험이름] [--no-capture] [--traps]
//   node cli.mjs traps   --zone <구역> --id <명소> [--max-calls N] [--tag …]      진짜 판정이 끝난 명소로 틀린 그림 세 건을 판정시킨다
//   node cli.mjs ledger  --zone <구역> [--id <명소>]                              건물 장부 검사(빈칸·반려)와 작업 지시
//   node cli.mjs prompt  --role make-settings|make-model|judge --zone <구역> --id <명소>   지시문을 만들어 해시와 문서 목록만 낸다(호출 없음)
//   node cli.mjs run     --zone <구역> [--max-calls N]                           구역의 명소를 차례로(설정 파일의 한도 안에서)
//   node cli.mjs find    --zone <구역> --id <명소> [--max-calls N] [--tag …]       찾기(4~7단계) 호출 → 받기 → 사진 확인 호출 → 장부 등록
//   node cli.mjs calls                                                          호출 기록 요약
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readCalls } from './lib/claude.mjs';
import { gate, loadDossier, writeOrders } from './lib/ledger.mjs';
import { judgeImages, lap, zoneTiles } from './lib/loop.mjs';
import { compareFromFiles, compareFromRound } from './lib/model2.mjs';
import { AGENTS, OUT } from './lib/paths.mjs';
import { judgePrompt, makeModelPrompt, makeSettingsPrompt } from './lib/prompts.mjs';
import { decide, judgementRow, readState, writeJudgement } from './lib/records.mjs';
import { findLandmark, loadList, locateBuilding, rankOf, usablePhotos } from './lib/subject.mjs';
import { runTraps } from './lib/traps.mjs';
import { findPhotos, recheckPhotos, runPython } from './lib/find.mjs';
import { recheck } from './lib/recheck.mjs';
import { apply, assign, empty, fix } from './lib/work.mjs';
import { readFloorReferences } from './lib/floor.mjs';
import { findPublic } from './lib/capture.mjs';
import { loadInventory } from './lib/existing.mjs';
import { writeState } from './lib/records.mjs';
import { namesOtherBuilding, suspectOther } from './lib/photoguard.mjs';
import { existsSync } from 'node:fs';
import { F } from './lib/paths.mjs';

const config = JSON.parse(readFileSync(process.env.LQ_AGENTS_CONFIG ?? join(AGENTS, 'config.json'), 'utf8'));
if (process.env.LQ_WINDOW_CALLS) config.limits.agentCallsPerWindow = Number(process.env.LQ_WINDOW_CALLS); // 청량리 시험 실행: 조정자가 호출 상한을 300번으로 올렸다
let [command, ...rest] = process.argv.slice(2);
// run이 부르는 모양: `--recheck=<일감 파일>` 등. 명령 이름으로 바꿔 받는다.
const flagged = process.argv.slice(2).find(arg => /^--(recheck|fix|apply|assign|empty-tasks)=/.test(arg));
if (flagged) { const [name, value] = [flagged.slice(2, flagged.indexOf('=')), flagged.slice(flagged.indexOf('=') + 1)]; command = { 'empty-tasks': 'empty' }[name] ?? name; rest = ['--job', value, ...process.argv.slice(2).filter(arg => arg !== flagged)]; }
const { values: o } = parseArgs({ args: rest, options: { zone: { type: 'string' }, size: { type: 'string' }, must: { type: 'boolean' }, id: { type: 'string' }, role: { type: 'string' }, 'max-calls': { type: 'string' }, tag: { type: 'string' }, only: { type: 'string' }, limit: { type: 'string' }, shard: { type: 'string' }, phase: { type: 'string' }, ids: { type: 'string' }, round: { type: 'string' }, shots: { type: 'string' }, day: { type: 'string' }, dusk: { type: 'string' }, out: { type: 'string' }, maker: { type: 'string' }, batch: { type: 'string' }, calls: { type: 'string' }, parallel: { type: 'string' }, tiles: { type: 'string' }, 'from-work': { type: 'boolean' }, job: { type: 'string' }, skip: { type: 'string' }, apply: { type: 'boolean' }, photo: { type: 'string' }, seen: { type: 'string' }, by: { type: 'string' }, faces: { type: 'string' }, cues: { type: 'string' }, stage: { type: 'string' }, class: { type: 'string' }, 'no-capture': { type: 'boolean' }, traps: { type: 'boolean' }, assign: { type: 'string' }, 'empty-tasks': { type: 'string' }, step: { type: 'string' } }, strict: false });
// 모든 호출의 `--skip <파일>`({"keys":[…]}): 다시 검증 일감이 남은 건물은 새로 만들지 않는다.
const skipKeys = new Set(o.skip && existsSync(o.skip) ? JSON.parse(readFileSync(o.skip, 'utf8')).keys ?? [] : []);
const skipped = item => (item.keys ?? []).some(key => skipKeys.has(key) || skipKeys.has(`osm/${key}`));
const budget = o['max-calls'] ? { tag: o.tag ?? 'test', max: Number(o['max-calls']) } : undefined;
const print = value => console.log(JSON.stringify(value, null, 1));

async function writeRunState(zone, results, extra = {}) {
  const left = results.filter(r => !['passed', 'deferred', 'auto'].includes(r.status));
  const waiting = left.find(r => r.resumeAt);
  mkdirSync(OUT, { recursive: true });
  const state = { v: 1, zone, at: new Date().toISOString(), remaining: left.length, resumeAt: waiting?.resumeAt ?? null, reason: waiting?.reason ?? (left[0]?.reason ?? null), landmarks: Object.fromEntries(results.map(r => [r.id, { status: r.status, reason: r.reason ?? null }])), ...extra };
  writeFileSync(join(OUT, 'state.json'), JSON.stringify(state, null, 1));
  return state;
}

try {
  if (command === 'calls') {
    const rows = readCalls({ all: true }), start = rows.filter(r => r.event === 'start'), end = new Map(rows.filter(r => r.event === 'end').map(r => [r.call, r]));
    print({ calls: start.length, byRole: Object.fromEntries([...new Set(start.map(r => r.role))].map(role => [role, start.filter(r => r.role === role).length])), ok: [...end.values()].filter(r => r.ok).length, failed: [...end.values()].filter(r => !r.ok).length, costUsd: Number([...end.values()].reduce((sum, r) => sum + (r.costUsd ?? 0), 0).toFixed(3)) });
  } else if (command === 'ledger') {
    const dossier = loadDossier(o.zone);
    if (!dossier) { print({ zone: o.zone, error: '건물 장부 파일이 없다' }); process.exitCode = 3; }
    else {
      const items = (o.id ? dossier.items.filter(i => i.id === o.id) : dossier.items).map(item => ({ id: item.id, name: item.name, ...(({ ok, blanks, rejected, orders }) => ({ ok, blanks, rejected, orders }))(gate(item)) }));
      for (const item of items) if (!item.ok) writeOrders(item.id, o.zone, item, '건물 장부에 빈칸이나 반려가 있다');
      print({ zone: o.zone, items: items.length, ok: items.filter(i => i.ok).length, blocked: items.filter(i => !i.ok).length, detail: o.id ? items : items.filter(i => !i.ok).slice(0, 20) });
      if (items.some(i => !i.ok)) process.exitCode = 3;
    }
  } else if (command === 'prompt') {
    const entry = findLandmark(o.id), dossier = loadDossier(o.zone), ledger = dossier?.items?.find(i => i.id === o.id);
    if (!ledger) throw new Error('건물 장부가 없다');
    const where = locateBuilding(entry, zoneTiles(o.zone)), photos = usablePhotos(o.id);
    const input = { landmark: entry, facts: where.facts, auto: where.shape ?? {}, photos, ledger, faces: [...new Set(photos.flatMap(p => p.faces ?? []))] };
    const built = o.role === 'make-model' ? makeModelPrompt(config, input) : o.role === 'judge' ? judgePrompt(config, { landmark: entry, facts: where.facts, images: [], photos }) : makeSettingsPrompt(config, input);
    print({ role: o.role, promptBytes: Buffer.byteLength(built.text), docs: built.docs.map(d => ({ name: d.name, from: d.from, part: d.part, bytes: d.bytes, sha256: d.sha256.slice(0, 12) })) });
  } else if (command === 'lap') {
    if (skipped(findLandmark(o.id))) { print({ id: o.id, skipped: '다시 검증 일감이 남아 있어 새로 만들지 않는다' }); process.exit(0); }
    const result = await lap(o.id, { config, zone: o.zone, budget, noCapture: o['no-capture'], stage: o.stage });
    let traps = null;
    if (o.traps && result.best) traps = await runTraps({ config, zone: o.zone, id: o.id, budget, state: result, noCapture: o['no-capture'] });
    await writeRunState(o.zone, [{ id: o.id, ...result }], traps ? { traps: { valid: traps.valid, passed: traps.passed, count: traps.count } } : {});
    print({ id: o.id, status: result.status, reason: result.reason, final: result.final, best: result.best && { stage: result.best.stage, round: result.best.round, okItems: result.best.okItems }, rounds: result.rounds.map(r => ({ stage: r.stage, round: r.round, verdict: r.verdict ?? (r.failed ? 'failed' : r.invalid ? 'invalid' : null), okItems: r.okItems, error: r.error })), traps: traps && { valid: traps.valid, count: traps.count, passed: traps.passed, kinds: traps.traps.map(t => ({ kind: t.kind, verdict: t.verdict, error: t.error, stopped: t.stopped })) }, orders: result.orders });
    if (!['passed', 'deferred', 'auto'].includes(result.status)) process.exitCode = 3;
  } else if (command === 'find') {
    const entry = findLandmark(o.id), where = locateBuilding(entry, zoneTiles(o.zone)), have = new Set(usablePhotos(o.id).flatMap(p => p.faces ?? []));
    const lines = existsSync(join(F, 'landmarks/searches.jsonl')) ? readFileSync(join(F, 'landmarks/searches.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(l => l.landmark === o.id) : [];
    const searched = [...new Map(lines.map(l => [`${l.step}|${l.face}`, { step: l.step, face: l.face, queries: l.queries, result: l.result, error: l.error }])).values()];
    const refsFile = join(F, 'landmarks/references.json'), allRefs = existsSync(refsFile) ? JSON.parse(readFileSync(refsFile, 'utf8')).items : [];
    const rejected = allRefs.filter(r => r.landmark === o.id && !(r.sameBuilding?.ok && r.sightFirst !== false)).map(r => ({ url: r.url, title: r.title, why: r.unusedReason, seen: r.sameBuilding?.seen?.slice(0, 160) }));
    const result = await findPhotos({ config, zone: o.zone, id: o.id, facts: where.facts, faces: entry.needs.filter(f => !have.has(f)), budget, searched, rejected });
    print(result);
  } else if (command === 'find-zone') {
    // 구역에서 면이 비어 있는 명소마다 찾기(4~7단계) → 받기 → 사진 확인 → 장부 등록. 순위 순서, 한도(5시간 60번)에 닿으면 멈추고 다시 시작할 시각을 적는다.
    const refsFile = join(F, 'landmarks/references.json');
    const shard = (o.shard ?? '1/1').split('/').map(Number);
    const wanted = loadList().filter(i => i.zone === o.zone && i.keys.length && i.kind === 'building' && (!o.class || i.class === o.class)).sort((a, b) => rankOf(a) - rankOf(b)).filter((_, n) => n % shard[1] === shard[0] - 1);
    const out = [], limit = Number(o.limit ?? 1e9);
    for (const item of wanted) {
      if (out.length >= limit) break;
      if (skipped(item)) { out.push({ id: item.id, rank: rankOf(item), skipped: '다시 검증 일감이 남아 있다' }); continue; }
      const have = new Set(usablePhotos(item.id).flatMap(p => p.faces ?? []));
      const missing = item.needs.filter(f => !have.has(f));
      if (!missing.length) { out.push({ id: item.id, rank: rankOf(item), skipped: '모든 면에 자료가 있다' }); continue; }
      const where = locateBuilding(item, zoneTiles(o.zone));
      if (!where) { out.push({ id: item.id, rank: rankOf(item), error: '대조표에서 건물을 찾지 못했다' }); continue; }
      const allRefs = existsSync(refsFile) ? JSON.parse(readFileSync(refsFile, 'utf8')).items : [];
      const rejected = allRefs.filter(r => r.landmark === item.id && !(r.sameBuilding?.ok && r.sightFirst !== false)).map(r => ({ url: r.url, title: r.title, why: r.unusedReason, seen: r.sameBuilding?.seen?.slice(0, 160) }));
      const lines = existsSync(join(F, 'landmarks/searches.jsonl')) ? readFileSync(join(F, 'landmarks/searches.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(l => l.landmark === item.id) : [];
      const searched = [...new Map(lines.map(l => [`${l.step}|${l.face}`, { step: l.step, face: l.face, queries: l.queries, result: l.result, error: l.error }])).values()];
      try {
        const result = await findPhotos({ config, zone: o.zone, id: item.id, facts: where.facts, faces: missing, budget, searched, rejected });
        const after = new Set(usablePhotos(item.id).flatMap(p => p.faces ?? []));
        out.push({ id: item.id, rank: rankOf(item), missingBefore: missing.length, missingAfter: item.needs.filter(f => !after.has(f)).length, added: result.added.length, refused: result.refused.length, photos: result.photos.map(p => ({ ok: p.ok, cues: p.cues })) });
      } catch (error) {
        out.push({ id: item.id, rank: rankOf(item), stopped: error.kind ?? 'error', reason: error.message, resumeAt: error.resumeAt ?? null });
        if (['window', 'usage-limit', 'budget'].includes(error.kind)) break;
      }
    }
    mkdirSync(join(OUT, 'finds'), { recursive: true });
    writeFileSync(join(OUT, 'finds', `${o.zone}-${shard.join('of')}.json`), JSON.stringify({ v: 1, zone: o.zone, at: new Date().toISOString(), landmarks: out }, null, 1));
    print({ zone: o.zone, landmarks: out.length, filled: out.filter(r => r.missingAfter === 0).length, skipped: out.filter(r => r.skipped).length, stopped: out.filter(r => r.stopped).length, detail: out.slice(0, 40) });
  } else if (command === 'floor') {
    // 서울 하한(floor-reference)과 사용자 화면(user)을 열어 읽은 수·구역 안 수·채택 수를 Tracker로 적는다(호출 없음).
    const read = await readFloorReferences({ zone: o.zone });
    print({ run: read.run, zone: o.zone, counts: read.counts, images: read.images.map(i => ({ file: i.rel, size: i.size })), user: read.user && { size: read.user.size }, lines: { 명소: read.picked.명소.length, 건물: read.picked.건물.length, 지면: read.picked.지면.length } });
  } else if (command === 'judge-model') {
    // 다른 담당이 만든 모형의 나란히·겹침 그림을 판정한다: --id <명소> --out <그림 폴더> --shots front,left,near,up [--maker 이름]
    const entry = findLandmark(o.id), where = locateBuilding(entry, zoneTiles(o.zone ?? entry.zone)), photos = usablePhotos(o.id);
    const dir = join(OUT, 'landmarks', o.id, `judge-${Date.now()}`);
    let shots = [], compare;
    if (o.day) {
      // 지도 화면(낮·해질녘)과 사진 한 장(--photo는 자료 번호 앞부분)으로 판정한다.
      const photo = photos.find(p => p.id.startsWith(o.photo) || (p.sha256 ?? '').startsWith(o.photo));
      if (!photo) throw new Error('사진을 찾지 못했다(--photo)');
      compare = await compareFromFiles({ photoFile: photo.path, day: o.day, dusk: o.dusk, dir });
      compare.extra = [];
    } else {
      shots = o.shots.split(',');
      compare = await compareFromRound({ out: o.out, shots, dir });
    }
    compare.extra = (compare.extra ?? []).concat(shots.slice(1).flatMap(name => [{ file: join(o.out, `${name}-pair.jpg`), name: `pair-${name}.jpg`, what: `사진 ${name}과 모형을 같은 화각으로 나란히 놓은 그림` }, { file: join(o.out, `${name}-blend.jpg`), name: `blend-${name}.jpg`, what: `사진 ${name} 위에 모형을 반투명으로 겹친 그림` }]).filter(e => existsSync(e.file)));
    const judged = await judgeImages({ config, budget, entry, facts: where.facts, photos, compare, label: `${o.id} 모형 판정 ${(o.out ?? o.day).split('/').slice(-2).join('/')}`, limits: config.limits, context: { landmark: o.id, zone: o.zone ?? entry.zone, stage: 'model', maker: o.maker ?? 'models' } });
    if (judged.stop) throw judged.error;
    const decided = decide(judged.output);
    writeJudgement(judgementRow({ landmark: o.id, zone: o.zone ?? entry.zone, compare, settings: o.maker ?? 'models', maker: o.maker ?? 'models', judge: judged.id, output: judged.output, decided, extra: { stage: 'model', trap: null } }));
    print({ verdict: decided.verdict, reasons: decided.reasons, items: judged.output.items.map(i => ({ id: i.item, ok: i.ok, change: i.change })), judge: judged.id, compare: compare.compare.file });
  } else if (command === 'assign') {
    print(await assign({ config, ordersFile: o.job, budget }));
  } else if (command === 'empty') {
    // run: `--empty-tasks=<파일> --step=9|10`(구역은 파일의 zone 또는 --zone). 시험·수동: `--from-work --tiles a,b`로 facts의 work.ndjson.gz에서 큰 건물부터.
    const tasksFile = o.job && existsSync(o.job) ? o.job : null, zone = o.zone ?? (tasksFile ? JSON.parse(readFileSync(tasksFile, 'utf8')).zone : null);
    if (!zone) throw new Error('구역을 알 수 없다(--zone)');
    print(await empty({ config, tasksFile, step: Number(o.step ?? 9), zone, budget, batch: Number(o.batch ?? 6), calls: Number(o.calls ?? 10), parallel: Number(o.parallel ?? 2), fromWork: Boolean(o['from-work']), tiles: o.tiles ? o.tiles.split(',') : null }));
  } else if (command === 'fix') {
    const job = JSON.parse(readFileSync(o.job, 'utf8')), list = loadList();
    const landmarkOf = () => list.find(item => (job.key && item.keys?.includes(job.key)) || item.name === job.name);
    const result = await fix({ job, inventory: loadInventory(), runLap: async (_job, wrong) => {
      const landmark = landmarkOf();
      if (!landmark) return { ok: false, why: '명단에 이 건물이 없어 다시 만들 수 없다' };
      const state = readState(landmark.id);
      state.carry = { previous: state.carry?.previous ?? null, feedback: wrong.map(p => ({ item: p.part, photo: '', ours: '', change: p.why })), comparePrev: null };
      writeState(landmark.id, state);
      const done = await lap(landmark.id, { config, zone: job.zone ?? landmark.zone, budget });
      return { ok: done.status === 'passed', why: done.status === 'passed' ? '틀린 부위를 반영해 다시 만들고 판정을 통과했다' : `${done.status}: ${done.reason ?? ''}` };
    } });
    print({ file: result.file, ok: result.ok, order: result.order ?? null });
  } else if (command === 'apply') {
    const job = JSON.parse(readFileSync(o.job, 'utf8')), landmark = loadList().find(item => (job.key && item.keys?.includes(job.key)) || item.name === job.name) ?? null;
    const result = await apply({ job, landmark, zoneTiles, locateBuilding });
    print({ file: result.file, ok: result.ok, published: result.published ?? null });
    if (!result.ok) process.exitCode = 1;
  } else if (command === 'recheck-queue') {
    // 다시 검증 큐를 준비한다: 청량리 명소가 먼저, 사진과 지도 조각이 있어 지금 사진 대조를 돌릴 수 있는 것이 그다음, 나머지는 기다리는 이유와 함께.
    const inv = loadInventory(), list = loadList();
    const rows = inv.items.map(item => {
      const landmark = list.find(l => (item.keys ?? []).some(k => l.keys?.includes(k) || l.keys?.includes(k.replace(/^osm\//, ''))) || l.name === item.names[0]);
      const photos = landmark ? usablePhotos(landmark.id).length : 0;
      let tile = null;
      if (landmark) { try { tile = locateBuilding(landmark, zoneTiles(landmark.zone))?.tile ?? null; } catch { tile = null; } }
      const inMap = tile && Boolean(findPublic(tile));
      const why = !landmark ? '명단에 없다' : !photos ? '사진 없음' : !tile ? '대조표에서 건물을 못 찾음' : !inMap ? `지도 빌드에 조각 ${tile}이 없다` : null;
      return { name: item.names[0], key: item.keys?.[0] ?? null, zone: landmark?.zone ?? null, landmark: landmark?.id ?? null, photos, tile, ready: !why, waiting: why, verdict: item.verdict };
    }).sort((a, b) => (b.zone === 'cheongnyangni') - (a.zone === 'cheongnyangni') || b.ready - a.ready);
    mkdirSync(join(OUT, 'recheck'), { recursive: true });
    writeFileSync(join(OUT, 'recheck-queue.json'), JSON.stringify({ v: 1, at: new Date().toISOString(), rows }, null, 1));
    const count = (f) => rows.filter(f).length;
    print({ entries: rows.length, ready: count(r => r.ready), cheongnyangni: count(r => r.zone === 'cheongnyangni'), cheongnyangniReady: count(r => r.zone === 'cheongnyangni' && r.ready), waiting: Object.fromEntries([...new Set(rows.filter(r => r.waiting).map(r => r.waiting.replace(/조각 .+이/, '조각이')))].map(why => [why, rows.filter(r => r.waiting?.replace(/조각 .+이/, '조각이') === why).length])) });
  } else if (command === 'recheck') {
    // 설계 22절 다시 검증 일감 하나. 결과는 F/agents/recheck/<일감 번호>.json.
    const job = JSON.parse(readFileSync(o.job, 'utf8'));
    const skip = o.skip && existsSync(o.skip) ? new Set(JSON.parse(readFileSync(o.skip, 'utf8')).keys ?? []) : new Set();
    const done = await recheck({ config, job, budget });
    print({ job: job.id, name: job.name, waiting: done.waiting ?? false, verdictFromParts: done.verdict ?? null, file: done.file, skipKeys: skip.size });
    if (done.error && ['usage-limit', 'window', 'budget'].includes(done.error.kind)) process.exitCode = 3;
  } else if (command === 'audit-photos') {
    // 사진 확인이 통과시킨 자료를 파일 이름·제목으로 전부 다시 본다(호출 없음). 다른 건물 이름이 적힌 자료는 --apply로 안 쓴다로 돌린다.
    const refsFile = join(F, 'landmarks/references.json'), items = JSON.parse(readFileSync(refsFile, 'utf8')).items, list = loadList();
    const byId = new Map(list.map(i => [i.id, i]));
    const rows = [], suspects = [];
    for (const ref of items) {
      const entry = byId.get(ref.landmark);
      if (!entry || (o.zone && entry.zone !== o.zone) || !ref.sameBuilding?.ok) continue;
      const other = namesOtherBuilding(ref, entry, list);
      if (other) rows.push({ id: ref.id, landmark: ref.landmark, name: entry.name, title: ref.title, url: ref.url, namesOther: other.name, otherId: other.id });
      else { const tokens = suspectOther(ref, entry); if (tokens) suspects.push({ id: ref.id, landmark: ref.landmark, name: entry.name, title: ref.title, tokens }); }
    }
    const checked = items.filter(r => r.sameBuilding?.ok && (!o.zone || byId.get(r.landmark)?.zone === o.zone)).length;
    if (o.apply && rows.length) print({ applied: runPython(config, 'mark', { landmark: o.id ?? 'all', marks: rows.map(r => ({ id: r.id, reason: `파일 이름·제목에 다른 건물(${r.namesOther})이 적혀 있다: ${r.title}` })) }) });
    mkdirSync(join(OUT, 'photo-audit'), { recursive: true });
    writeFileSync(join(OUT, 'photo-audit', `${o.zone ?? 'all'}.json`), JSON.stringify({ v: 1, at: new Date().toISOString(), checkedOk: checked, flagged: rows, suspects }, null, 1));
    print({ zone: o.zone ?? 'all', 같은건물로통과한사진: checked, 다른건물이름이적힌사진: rows.length, 이름이_이_명소와_다른_건물꼴인_사진: suspects.length, rows, suspects });
  } else if (command === 'confirm-photo') {
    // 사람(조정자)이 사진을 직접 열어 본 확인을 장부에 적는다: --id <명소> --photo <자료 번호 앞부분> --seen <본 것> --by <누가> [--faces front,roof]
    const refsFile = join(F, 'landmarks/references.json'), ref = JSON.parse(readFileSync(refsFile, 'utf8')).items.find(r => r.landmark === o.id && r.id.startsWith(o.photo));
    if (!ref) throw new Error('자료를 찾지 못했다');
    print(runPython(config, 'confirm', { landmark: o.id, confirms: [{ id: ref.id, cues: ['주소', '길 모양'].slice(0, Number(o.cues ?? 2)), seen: o.seen, by: o.by, faces: o.faces ? o.faces.split(',') : null }] }));
  } else if (command === 'recheck-photos') {
    const entry = findLandmark(o.id), where = locateBuilding(entry, zoneTiles(o.zone));
    print(await recheckPhotos({ config, zone: o.zone, id: o.id, facts: where.facts, budget, only: o.only ? o.only.split(',') : null }));
  } else if (command === 'traps') {
    const state = readState(o.id);
    const traps = await runTraps({ config, zone: o.zone, id: o.id, budget, state, noCapture: o['no-capture'] });
    print(traps);
    if (!traps.valid) process.exitCode = 4;
  } else if (command === 'phase') {
    // 명소 단계를 한 번에 한 가지씩: --phase make|capture|judge [--round N] [--ids a,b]. 1순위 명소 전부에 같은 단계를 건 뒤 멈춘다(다음 단계는 따로 부른다).
    const ids = o.ids ? o.ids.split(',') : loadList().filter(i => i.zone === o.zone && i.keys.length && i.kind === 'building' && rankOf(i) === 1 && !skipped(i)).map(i => i.id);
    const out = [];
    for (const id of ids) {
      const state = await lap(id, { config, zone: o.zone, budget, phase: o.phase === 'judge' ? undefined : o.phase, round: Number(o.round ?? 1), stage: 'model', must: o.must === true });
      out.push({ id, status: state.status ?? null, reason: state.reason ?? null });
      if (['waiting', 'budget'].includes(state.status)) break;
    }
    print({ phase: o.phase, round: o.round ?? 1, landmarks: out.length, results: out });
  } else if (command === 'batch') {
    // 전용 모형이 없는 명소 건물을 묶어서 만든다: --zone <구역> [--size 5] [--max-calls N]. 실패한 곳은 다음 묶음에서 다시 한다. 남으면 종료 코드 1.
    const { makeBatch, pending } = await import('./lib/batch.mjs');
    const size = Number(o.size ?? 5), most = Number(o['max-calls'] ?? Infinity), tries = new Map();
    let calls = 0, left = pending(o.zone); const bad = []; let stop = null;
    const take = () => { if (stop || calls >= most) return null; const busy = take.busy ??= new Set(), group = left.list.filter(g => !busy.has(g.where.key) && (tries.get(g.where.key) ?? 0) < 3).slice(0, size); group.forEach(g => { busy.add(g.where.key); tries.set(g.where.key, (tries.get(g.where.key) ?? 0) + 1); }); if (group.length) calls++; return group.length ? group : null; };
    await Promise.all(Array.from({ length: config.limits.agents }, async () => { for (let group = take(); group; group = take()) {
      try { const r = await makeBatch({ config, zone: o.zone, group }); bad.push(...r.bad); console.log(`만듦 ${r.ok.length} · 다시 ${r.bad.length} · ${r.ok.join(', ')}`); }
      catch (error) { console.log(`호출 실패 ${error.kind ?? ''} ${error.message.slice(0, 160)}`); if (['usage-limit', 'window', 'budget'].includes(error.kind)) stop = error.kind; }
      group.forEach(g => take.busy.delete(g.where.key)); left = pending(o.zone);
    } }));
    print({ 건물: left.total, 남은곳: left.list.length, 호출: calls, 못이은명소: left.lost, 멈춤: stop, 다시한이유: bad.slice(0, 12) });
    process.exitCode = left.list.length ? 1 : 0;
  } else if (command === 'run') {
    if (o.assign || o['empty-tasks']) { print({ error: '배정·빈 항목 찾기는 아직 이 실행기에 없다(찾기 역할)' }); process.exitCode = 2; }
    else {
      // 순위 순서(landmarks가 명단에 붙인다): 1순위가 모두 통과하기 전에는 2순위로 가지 않는다. 남은 곳은 빼지 않고 대기열에 둔다.
      const wanted = loadList().filter(i => i.zone === o.zone && i.keys.length && i.kind === 'building');
      const byRank = r => wanted.filter(i => rankOf(i) === r);
      const results = new Map();
      let stopped = null;
      outer: for (const rank of [1, 2, 3]) {
        const group = byRank(rank);
        for (let pass = 1; pass <= (rank === 1 ? config.limits.rank1Laps : 1); pass++) {
          const todo = group.filter(i => !['passed', 'auto'].includes(results.get(i.id)?.status));
          if (!todo.length) break;
          for (const item of todo) {
            if (skipped(item)) { results.set(item.id, { id: item.id, status: 'queued', reason: '다시 검증 일감이 남아 있어 새로 만들지 않는다' }); continue; }
            const state = await lap(item.id, { config, zone: o.zone, budget });
            results.set(item.id, { id: item.id, ...state });
            if (['waiting', 'budget'].includes(state.status)) { stopped = state; break outer; }
          }
        }
        // 이 순위가 다 끝나지 않았으면 다음 순위로 가지 않는다(설정 맞추기·자동 설정은 기다린다).
        if (rank === 1 && group.some(i => results.get(i.id)?.status !== 'passed')) { stopped = stopped ?? { status: 'rank1-open', reason: '1순위가 끝나기 전에는 2순위로 가지 않는다' }; break; }
        if (rank === 2 && group.some(i => !['passed', 'deferred'].includes(results.get(i.id)?.status))) break;
      }
      const all = wanted.map(i => results.get(i.id) ?? { id: i.id, status: 'queued', reason: `순위 ${rankOf(i)} 대기열` });
      const state = await writeRunState(o.zone, all.map(r => ({ ...r, status: r.status === 'deferred' && r.rank === 1 ? 'queued' : r.status })));
      print({ zone: o.zone, landmarks: wanted.length, byRank: [1, 2, 3].map(r => ({ rank: r, total: byRank(r).length, passed: byRank(r).filter(i => ['passed', 'auto'].includes(results.get(i.id)?.status)).length })), status: Object.fromEntries([...new Set(all.map(r => r.status))].map(s => [s, all.filter(r => r.status === s).length])), remaining: state.remaining, stopped: stopped?.reason ?? null });
    }
  } else { console.error('명령: lap | phase | traps | find | find-zone | floor | recheck-queue | recheck | audit-photos | confirm-photo | recheck-photos | ledger | prompt | run | calls'); process.exitCode = 2; }
} catch (error) { console.error(`오류: ${error.message}`); process.exitCode = 1; }
