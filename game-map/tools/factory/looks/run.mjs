// 명소 사진 단계 전체: 명령 하나로 구역의 명소마다 폴백 사다리를 끝까지 내려가 모형의 생김새(looks)를 채우고 사진과 대조한다.
//   node tools/factory/looks/run.mjs --zone <구역> [--limit N] [--only id,id] [--rounds 3] [--fresh]
// 흐름(앞 단계 전체를 기다리는 곳이 없다): 정본 기록(5단계)·항공 사진(4단계)은 처음에 모든 명소에 한꺼번에 → 사진 찾기(find, 호스트마다 1초 간격이되 호스트끼리는 나란히)
//   → 0~1장이면 5곳이 모이는 대로 웹 찾기(webfind) → 사진이 나오는 대로 3곳씩 읽기(read) → 읽은 명소는 바로 모형을 찍어 사진과 대조(compare, 최대 3번)
//   → 마지막에 다른 명소의 결과가 필요한 것만: 3단계 같은 단지·기관, 6단계 비슷한 명소, 7단계 클래스, 그리고 사진이 없는 명소의 대조.
// 항목마다 합치는 차례: 1·2 사진 → 3 같은 단지 → 4 항공 → 5 정본 기록 → 6 비슷한 명소 → 7 클래스. 한 단계에서 나온 항목은 채우고 빈 항목만 다음 단계로 간다.
// 중간에 멈춰도 이어서 한다(F/looks/<구역>.state.json). 다시 돌리면 5~7단계로 채운 명소는 이름을 바꿔 1단계를 새로 시도한다.
// 산출: F/looks/<구역>.looks.json · <구역>.record.json(항목마다 단계와 자료, 서버 기록용) · <구역>.json(결과 표) · <구역>.suspect.json(연결 의심) · <구역>-sheet.jpg(대조 그림 한 장).
// 종료 코드: 모형이 없거나 빈 항목이 남은 명소가 하나라도 있으면 0이 아니다. 사진이 없다는 이유로는 막지 않고 이름을 출력한다.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOOKS, F, args, core, meters, readJson, safe, writeJson } from './lib.mjs';
import { ITEMS, ITEM_LABEL, STEPS, lookFromItems } from './schema.mjs';
import { buildUnits } from './units.mjs';
import { candidatesFor, download, existingPhotos, metaOf, zoneCommons, zoneWikidata } from './find.mjs';
import { webFind } from './webfind.mjs';
import { aerialCrops, readAerial, readBatch } from './read.mjs';
import { fromClass, fromGroup, fromLedger, fromNeighbors, isObserved, loadLedger, stepTable } from './ladder.mjs';
import { compareRound, ledgerCheck, referenceFor, wrongItems } from './compare.mjs';
import { contactSheet } from './sheet.mjs';
import { callsLogged, callsMade } from './ask.mjs';
import { instances } from '../landmarks/instances.mjs';

const o = args(), zone = o.zone, rounds = +(o.rounds ?? 3), log = text => console.log(text);
if (!zone) { console.error('--zone <구역>이 필요하다'); process.exit(2); }
const PY = process.env.LQ_FACTORY_LANDMARKS_PY ?? join(F, 'venvs/venv-landmarks/bin/python');
const stateFile = join(LOOKS, `${zone}.state.json`), state = o.fresh ? { zone, records: {} } : readJson(stateFile, { zone, records: {} }), save = () => writeJson(stateFile, state);

/** 앞 단계가 내놓는 대로 받는 줄. take(n)은 n개가 모이거나 줄이 닫히면 돌려주고, 닫히고 비면 null이다. */
const queue = () => { const items = [], waiting = []; let closed = false; const wake = () => { for (const w of waiting.splice(0)) w(); };
  return { push(x) { items.push(x); wake(); }, close() { closed = true; wake(); }, async take(n) { for (;;) { if (items.length >= n || closed && items.length) return items.splice(0, n); if (closed) return null; await new Promise(done => waiting.push(done)); } } }; };
const workers = (q, size, count, handler) => Promise.all(Array.from({ length: count }, async () => { for (let batch; (batch = await q.take(size));) { try { await handler(batch); } catch (error) { log('단계 실패: ' + String(error.message).slice(0, 120)); } } }));
const pool = async (jobs, size, work) => { let next = 0; await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, async () => { while (next < jobs.length) await work(jobs[next++]); })); };

let { units, guided, total, lost } = buildUnits(zone);
const pick = (() => {
  let list = [...units].sort((a, b) => (a.generic - b.generic) || (a.rank - b.rank) || b.areaM2 - a.areaM2);
  if (o.only) list = list.filter(u => o.only.split(',').some(id => u.ids.includes(id) || u.key.includes(id)));
  return o.limit ? list.slice(0, +o.limit) : list;
})();
const unitById = new Map(units.map(u => [u.id, u]));
const recordOf = u => state.records[u.id] ??= { id: u.id, ids: u.ids, tries: 0, items: {}, photos: [] };
const ledger = loadLedger(zone, units), rep = new Map();
for (const u of units) if (u.group?.startsWith('apt:')) { const cur = rep.get(u.group); if (!cur || u.areaM2 > cur.areaM2) rep.set(u.group, u); }
const isGroupFollower = u => u.group?.startsWith('apt:') && rep.get(u.group)?.id !== u.id;

// 이전 상태(항목이 한 곳에 섞여 있던 기록)를 사진 항목과 항공 항목으로 나눈다.
for (const u of pick) { const r = recordOf(u); r.photoItems ??= Object.fromEntries(Object.entries(r.items).filter(([, i]) => i.step <= 2)); r.aerialItems ??= Object.fromEntries(Object.entries(r.items).filter(([, i]) => i.step === 4 && i.from?.kind === '항공 사진')); }

// 사진 판정 규칙이 바뀐 판(readV 2: 외관이 보이는 사진만)이면 사진에서 읽은 값을 지우고 다시 읽는다. 받은 사진은 그대로 쓴다.
for (const u of pick) { const r = recordOf(u); if (r.readV !== 2) { r.photoItems = {}; r.photos = []; r.readFiles = []; r.badFiles = []; r.read = false; r.compared = false; r.readV = 2; } r.readFiles ??= []; r.badFiles ??= []; }

// 명소와 건물을 잇는 번호가 바뀐 명소: 건물에 붙은 결과(항공, 대조)만 버리고 사진과 사진에서 읽은 값은 명소 id로 둔다.
for (const u of pick) { const r = recordOf(u); if (r.key && r.key !== u.key) { r.aerialItems = {}; for (const item of Object.values(r.photoItems)) delete item.compare; r.compare = null; r.aerialDone = r.hasAerial = false; r.done = false; r.keyChanged = { from: r.key, to: u.key }; log(`[건물 번호 바뀜] ${u.name}: ${r.key} → ${u.key}, 건물에 붙은 결과를 다시 한다`); } r.key = u.key; }
// 다시 돌리기: 5~7단계로 채운 명소는(끝난 지 12시간이 지났거나 --retry면) 이름을 바꿔 1단계부터 새로 찾는다.
for (const u of pick) { const r = recordOf(u); if (r.done && Object.values(r.items).some(i => i.step >= 5) && (o.retry || Date.now() - (r.doneAt ?? 0) > 12 * 3600e3)) { r.tries++; r.found = r.webDone = false; r.done = false; r.retried = true; } }

for (const u of pick) { const r = recordOf(u); if (r.webDone && !r.webOk && !metaOf(u).photos.length) r.webDone = false; }
log(`명소 ${total}곳 · 건물 ${units.length} · 손 모형 ${guided.length} · 이번에 ${pick.length}건물`);
const stage = { 기록: 0, 항공: 0, '1차사진': 0, 웹: 0, 읽기: 0, 모형: 0 }, near = u => units.filter(v => v.id !== u.id && !v.generic && meters(u, v) < 150).slice(0, 6).map(v => v.name);
const timer = setInterval(() => log(`[진행] 정본 기록 ${stage.기록}/${pick.length} · 항공 ${stage.항공} · 1차 사진 ${stage['1차사진']} · 웹 ${stage.웹} · 읽기 ${stage.읽기} · 모형 대조 ${stage.모형} (호출 ${callsMade()})`), 60000);

// ── 1. 정본 기록(5단계): 사진을 기다릴 필요가 없다 ──
for (const u of pick) { const r = recordOf(u); r.ledgerItems = {}; fromLedger(u, { items: r.ledgerItems }, ledger.get(u.key) ?? {}); stage.기록++; }
save();

// ── 2. 흐름 ──
const webQ = queue(), readQ = queue(), cmpQ = queue();
const needsRead = u => { const r = recordOf(u); return !isGroupFollower(u) && metaOf(u).photos.some(p => !r.readFiles.includes(p.file)); };
const route = u => { if (metaOf(u).photos.length < 2 && !recordOf(u).webDone && !isGroupFollower(u)) webQ.push(u); else readQ.push(u); };

const aerialTask = async () => {
  const need = pick.filter(u => !recordOf(u).aerialDone); if (!need.length) return;
  const crops = aerialCrops(need, PY, zone), ready = need.filter(u => crops.get(u.key)), batches = []; for (let i = 0; i < ready.length; i += 4) batches.push(ready.slice(i, i + 4));
  for (const u of need) { recordOf(u).hasAerial = !!crops.get(u.key); if (!crops.get(u.key)) { recordOf(u).aerialDone = true; stage.항공++; } }
  await pool(batches, 2, async group => { let got; try { got = await readAerial(group.map(unit => ({ unit, rel: `${safe(unit.id)}/aerial.jpg` }))); } catch (error) { log('항공 읽기 실패: ' + error.message.slice(0, 100)); return; } for (const unit of group) { const r = recordOf(unit); r.aerialItems = got.get(unit.key) ?? {}; r.aerialDone = true; stage.항공++; } save(); });
};
const findTask = () => pool(pick, 8, async u => {
  const r = recordOf(u);
  if (!r.found && !(isGroupFollower(u) && !u.generic)) { const { list, tried } = await candidatesFor(u, ctx, r.tries), meta = await download(u, list, tried, { round: r.tries }); r.found = true; r.photoCount = meta.photos.length; save(); log(`[찾기] ${u.name}: ${meta.photos.length}장`); }
  stage['1차사진']++; route(u);
});
const webTask = () => workers(webQ, 5, 4, async batch => { const got = await webFind(batch, { round: recordOf(batch[0]).tries, log }); for (const u of batch) { const r = recordOf(u); r.webTry = (r.webTry ?? 0) + 1; if (got.failed.has(u.id) && r.webTry < 3) { webQ.push(u); continue; } r.webDone = r.webOk = true; stage.웹++; readQ.push(u); } save(); });
/** 사진을 읽어 기록한다. 이미 읽은 사진은 다시 읽지 않고, 외관이 아니라고 본 사진은 badFiles에 넣는다. */
async function readUnits(list) {
  const todo = list.filter(needsRead); if (!todo.length) return;
  const entries = todo.map(unit => ({ unit, near: near(unit), photos: metaOf(unit).photos.filter(p => !recordOf(unit).readFiles.includes(p.file)).slice(0, 4).map(p => ({ ...p, rel: `${safe(unit.id)}/${p.file}` })) }));
  let got; try { got = await readBatch(entries, { label: 'read' }); } catch (error) { log('읽기 실패: ' + (error.message || error.kind || '').slice(0, 100)); got = new Map(); }
  for (const { unit, photos } of entries) {
    const r = recordOf(unit), one = got.get(unit.key); if (!one) continue;
    r.compared = false; r.read = true; r.wrong = one.wrong ?? r.wrong; r.dropped = one.dropped;
    r.photos = [...(r.photos ?? []).filter(p => !one.photos.some(q => q.file === p.file)), ...one.photos];
    for (const p of photos) { if (!r.readFiles.includes(p.file)) r.readFiles.push(p.file); }
    for (const p of one.photos) if (p.same !== 'yes' && !r.badFiles.includes(p.file)) r.badFiles.push(p.file);
    for (const [name, item] of Object.entries(one.items)) if (!r.photoItems[name] || item.step < r.photoItems[name].step) r.photoItems[name] = item;
    log(`[읽음] ${unit.name}: 사진 ${photos.length}장 중 외관 ${one.photos.filter(p => p.same === 'yes').length}장, 항목 ${Object.keys(one.items).length}개`);
  }
}
const readTask = () => workers(readQ, 3, 4, async batch => {
  await readUnits(batch);
  for (const u of batch) { const r = recordOf(u); if (needsRead(u) && (r.readTry = (r.readTry ?? 0) + 1) < 3) { readQ.push(u); continue; } stage.읽기++; if (r.read || isGroupFollower(u)) { suspectOf(u); if (!r.suspect && !r.compared) cmpQ.push(u); } }
  save();
});
/** 연결 의심: 사진에서 센 층수가 지도 건물의 층수와 3층 넘게 다르면 생김새를 채우지 않고 이름만 모은다. */
function suspectOf(u) {
  const r = recordOf(u), seen = r.wrong?.floorsSeen ?? r.photos.filter(p => p.same === 'yes' && p.floorsSeen).map(p => p.floorsSeen).sort((a, b) => b - a)[0];
  r.suspect = seen && u.floors && Math.abs(seen - u.floors) >= 3 || r.wrong ? { floorsSeen: seen ?? null, mapFloors: u.floors, why: r.wrong?.why ?? `사진의 ${seen}층과 지도 건물의 ${u.floors}층이 다르다` } : null;
  if (r.suspect) log(`[연결 의심] ${u.name}: 지도 ${u.floors}층, 사진 ${seen ?? '?'}층`);
}

const buildMade = looksNow => instances(zone, { looks: looksNow }).made, outDir = join(LOOKS, '.compare', zone);
const peersNow = () => units.filter(u => state.records[u.id]).map(u => ({ unit: u, record: { items: state.records[u.id].photoItems ?? {}, photos: state.records[u.id].photos } }));
/** 대조용 임시 기록: 사진 항목은 같은 객체라 고친 값이 그대로 남는다. 나머지 항목(정본 기록 등)은 모형이 서도록 채운다. */
const workRecord = u => { const r = recordOf(u); if (r.assembled) return { items: r.items, photos: r.photos, hasAerial: r.hasAerial }; return { items: { ...r.ledgerItems, ...r.aerialItems, ...r.photoItems }, photos: r.photos, hasAerial: r.hasAerial }; };
async function compareUnits(list, late) {
  let targets = list.map(u => { const work = workRecord(u), ref = referenceFor(u, work, peersNow()); return ref && ITEMS.some(n => n !== 'roof' && isObserved(work.items[n])) && (late || (work.photos ?? []).some(p => p.same === 'yes')) ? { unit: u, record: work, ref } : null; }).filter(Boolean);
  const all = [...targets];
  for (let round = 1; round <= rounds && targets.length; round++) { const { changed } = await compareRound({ targets, build: buildMade, outDir, round, log }); targets = targets.filter(t => wrongItems(t.record).length && round < rounds); for (const t of all) recordOf(t.unit).compare = t.record.compare ?? null; save(); if (!changed) break; }
  for (const t of all) { recordOf(t.unit).compare = t.record.compare ?? null; recordOf(t.unit).compareWhy = t.record.compare?.verdicts?.length ? null : t.record.compareWhy ?? '판정이 없다'; }
  for (const u of list) { const r = recordOf(u); if (!all.some(t => t.unit.id === u.id)) { const work = workRecord(u), ref = referenceFor(u, work, peersNow()); r.compareWhy = !ref ? '기준 사진·항공 그림이 없다' : !ITEMS.some(n => n !== 'roof' && isObserved(work.items[n])) ? '사진에서 본 항목이 없다' : '사진 기준이 아니다'; } if (all.some(t => t.unit.id === u.id) && recordOf(u).compareWhy && late) { /* 다시 시도 대상 */ } else r.compared = true; if (r.compared) stage.모형++; }
}
const cmpTask = () => workers(cmpQ, 6, 2, async batch => { await compareUnits(batch, false); save(); });

const ctx = { wikidata: await zoneWikidata(units, {}), existing: existingPhotos(), commonsGeo: await zoneCommons(pick, {}) };
for (const u of pick) recordOf(u).assembled = false;
const aerialP = aerialTask(), findP = findTask(), webP = webTask(), readP = readTask(), cmpP = cmpTask();
findP.then(() => webQ.close()); Promise.all([findP, webP]).then(() => readQ.close()); readP.then(() => cmpQ.close());
await Promise.all([aerialP, findP, webP, readP, cmpP]); save();

// ── 사진 거르기: 같은 사진이 둘 이상의 건물에 붙으면 그 사진에 찍힌 건물 하나에만 쓰고, 외관 사진이 없는 명소는 이름을 바꿔 다시 웹에서 찾아 읽는다 ──
const sums = new Map(), sumOf = (u, p) => { const k = u.id + '/' + p.file; if (!sums.has(k)) { const f = join(LOOKS, safe(u.id), p.file); sums.set(k, existsSync(f) ? createHash('sha1').update(readFileSync(f)).digest('hex') : k); } return sums.get(k); };
function dedupePhotos() {
  const byHash = new Map(); let moved = 0;
  for (const u of pick) for (const p of recordOf(u).photos ?? []) if (p.same === 'yes') { const h = sumOf(u, p); (byHash.get(h) ?? byHash.set(h, []).get(h)).push({ u, p }); }
  for (const group of byHash.values()) {
    if (group.length < 2) continue;
    const named = g => core(g.p.evidence ?? '').includes(core(g.u.by?.name ?? '').slice(0, 5)) && core(g.u.by?.name ?? '').length > 2 || core(g.p.evidence ?? '').includes(core(g.u.name).slice(0, 5)) && core(g.u.name).length > 2;
    const owner = group.find(named) ?? [...group].sort((a, b) => b.u.areaM2 - a.u.areaM2)[0];
    for (const g of group) if (g !== owner) { const r = recordOf(g.u); g.p.same = 'no'; g.p.evidence = `같은 사진이 ${owner.u.name}에 쓰였다: ` + (g.p.evidence ?? ''); if (!r.badFiles.includes(g.p.file)) r.badFiles.push(g.p.file); for (const [name, item] of Object.entries(r.photoItems)) if (item.from?.file === g.p.file) delete r.photoItems[name]; r.compared = false; moved++; }
  }
  return moved;
}
async function cleanPhotos() {
  for (let pass = 1; pass <= 2; pass++) {
    const moved = dedupePhotos(), need = pick.filter(u => !isGroupFollower(u) && !recordOf(u).suspect && !(recordOf(u).photos ?? []).some(p => p.same === 'yes') && (recordOf(u).cleanTry ?? 0) < pass);
    log(`[사진 거르기 ${pass}] 같은 사진이 여러 건물에 붙은 것 ${moved}장 정리, 외관 사진이 없는 명소 ${need.length}곳을 다시 찾는다`);
    if (!need.length) break;
    for (const u of need) recordOf(u).cleanTry = pass;
    await webFind(need, { round: recordOf(need[0]).tries + pass, log });
    const batches = []; for (let i = 0; i < need.length; i += 3) batches.push(need.slice(i, i + 3));
    await pool(batches, 4, async b => { await readUnits(b); });
    save();
  }
  dedupePhotos(); for (const u of pick) { const r = recordOf(u); if (!r.suspect && !r.compared && r.read) suspectOf(u); } save();
}
await cleanPhotos();

// ── 3. 다른 명소의 결과가 필요한 것만 마지막에: 3 같은 단지·기관 → 4 항공 → 5 정본 기록 → 6 비슷한 명소 → 7 클래스 ──
for (const u of pick) { const r = recordOf(u), rec = { items: { ...r.photoItems } }; fromGroup(u, rec, peersNow()); for (const [n, i] of Object.entries(r.aerialItems ?? {})) rec.items[n] ??= i; for (const [n, i] of Object.entries(r.ledgerItems)) rec.items[n] ??= i; r.items = rec.items; }
const peers = () => units.filter(u => state.records[u.id]).map(u => ({ unit: u, record: state.records[u.id] }));
for (const u of pick) fromNeighbors(u, recordOf(u), peers());
for (const u of pick) { fromClass(u, recordOf(u)); const r = recordOf(u); r.assembled = true; r.done = true; r.doneAt = Date.now(); }
save();
// 대조하지 않은 명소: 사진이 있는 것(앞의 대조가 실패했거나 사진을 다시 읽은 것)과 같은 단지·항공 사진이 기준인 것을 모두 대조한다.
for (let again = 0; again < 2; again++) { const late = pick.filter(u => !recordOf(u).compared && !recordOf(u).suspect), batches = []; for (let i = 0; i < late.length; i += 6) batches.push(late.slice(i, i + 6)); if (!batches.length) break; await pool(batches, 2, async b => { await compareUnits(b, true); save(); }); }
clearInterval(timer);

// ── 상태와 결과 ──
const final = new Map(), rows = [], missing = [];
for (const u of pick) {
  const r = recordOf(u), wrong = wrongItems(r), bad = ledgerCheck(u, r), observed = ITEMS.filter(n => n !== 'roof' && isObserved(r.items[n]));
  const judged = ITEMS.some(n => r.items[n]?.compare), empty = ITEMS.filter(n => !r.items[n]);
  r.status = r.suspect ? '연결 의심' : wrong.length || bad.length ? `다름(${[...wrong, ...bad.map(b => b.item)].map(n => ITEM_LABEL[n.item ?? n] ?? n).filter((x, i, a) => a.indexOf(x) === i).join('·')})` : judged ? '맞음' : observed.length ? `미대조(${r.compareWhy ?? '사유 없음'})` : '사진·항공 없음(정본 기록·짐작으로 채움)';
  r.kindOfEvidence = observed.length ? '본 것(1~4단계)' : '기록(5~7단계)'; if (empty.length) missing.push({ id: u.id, name: u.name, why: '빈 항목 ' + empty.join(',') });
  const look = lookFromItems(r.items, { mapFloors: u.floors }); if (!r.suspect && Object.keys(look).length) final.set(u.key, look);
}
// 모형이 서는지 확인한다. 부품(extra)이 한도를 넘거나 안 서면 부품만 빼고, 그래도 안 서면 빠진 명소로 센다.
{
  const { partsModel } = await import('../../../src/world-real/factory/index.js'), made = buildMade(Object.fromEntries(final));
  for (const u of pick) { const m = made.get(u.key); if (!m) { missing.push({ id: u.id, name: u.name, why: '모형이 없다' }); continue; }
    const ctxModel = { outlines: [m.building.ring], holes: m.building.holes, heightM: m.building.heightM, floors: m.building.floors, year: m.building.year, use: m.building.use };
    try { partsModel(m.model, ctxModel); } catch (error) { const look = final.get(u.key); if (look?.extra) { delete look.extra; log(`[부품 제거] ${u.name}: ${error.message.slice(0, 80)}`); try { partsModel(buildMade(Object.fromEntries(final)).get(u.key).model, ctxModel); } catch (again) { missing.push({ id: u.id, name: u.name, why: again.message.slice(0, 80) }); } } else missing.push({ id: u.id, name: u.name, why: error.message.slice(0, 80) }); } }
}
const looksFile = join(LOOKS, `${zone}.looks.json`), previous = readJson(looksFile, {}); writeJson(looksFile, { ...previous, ...Object.fromEntries(final) });
const recs = pick.map(u => ({ ...recordOf(u), name: u.name, key: u.key, kind: u.kind, group: u.group, photoSources: metaOf(u).photos.map(p => ({ file: p.file, source: p.source, page: p.page, license: p.license, author: p.author, taken: p.taken })), tried: metaOf(u).tried }));
const all = Object.values(state.records).filter(r => unitById.has(r.id) || true);
writeJson(join(LOOKS, `${zone}.record.json`), { zone, at: new Date().toISOString(), records: all.map(r => ({ ...r, photos: r.photos?.map(p => ({ file: p.file, same: p.same, role: p.role })) })) });
const statusCount = {}; for (const r of recs) statusCount[r.status.replace(/\(.*\)/u, '')] = (statusCount[r.status.replace(/\(.*\)/u, '')] ?? 0) + 1;
const bySource = {}; for (const u of pick) for (const p of metaOf(u).photos) bySource[p.source] = (bySource[p.source] ?? 0) + 1;
const noPhoto = pick.filter(u => !metaOf(u).photos.length && !isGroupFollower(u)).map(u => u.name);
const suspects = pick.filter(u => recordOf(u).suspect).map(u => ({ id: u.id, ids: u.ids, name: u.name, key: u.key, ...recordOf(u).suspect }));
writeJson(join(LOOKS, `${zone}.suspect.json`), suspects);
const itemCount = { '본 것(1~4단계)': 0, '정본 기록(5단계)': 0, '비슷한 명소(6단계)': 0, '종류 클래스(7단계)': 0 }; for (const r of recs) for (const n of ITEMS) { const st = r.items[n].step; itemCount[st <= 4 ? '본 것(1~4단계)' : st === 5 ? '정본 기록(5단계)' : st === 6 ? '비슷한 명소(6단계)' : '종류 클래스(7단계)']++; }
const uncompared = {}; for (const r of recs) if (r.status.startsWith('미대조')) uncompared[r.status] = (uncompared[r.status] ?? 0) + 1;
const wrongItemCount = {}; for (const r of recs) if (r.status.startsWith('다름')) for (const n of ITEMS) if (r.items[n]?.compare && !r.items[n].compare.ok) wrongItemCount[ITEM_LABEL[n]] = (wrongItemCount[ITEM_LABEL[n]] ?? 0) + 1;
const noExterior = pick.filter(u => !(recordOf(u).photos ?? []).some(p => p.same === 'yes') && metaOf(u).photos.length).length;
const table = { zone, 항목수: itemCount, 미대조사유: uncompared, 다름항목수: wrongItemCount, 사진은있으나외관아님: noExterior, at: new Date().toISOString(), 명소: total, 건물: units.length, 손모형: guided.length, 이번건물: pick.length, 빠진수: missing.length, 빠진: missing, 못이음수: lost.length, 못이음: lost, 연결의심: suspects, 상태: statusCount, 단계표: stepTable(recs), 출처별사진: bySource, 사진없는건물: noPhoto, 호출: { 이번: callsMade(), 기록합계: callsLogged() }, 건물별: recs.map(r => ({ id: r.id, ids: r.ids, name: r.name, status: r.status, 근거: r.kindOfEvidence, 항목: Object.fromEntries(ITEMS.map(n => [n, { 단계: r.items[n].step, 자료: r.items[n].from?.page ?? r.items[n].from?.source ?? r.items[n].from?.peer ?? r.items[n].from?.kind }])) })) };
writeJson(join(LOOKS, `${zone}.json`), table);
{
  const sheetRows = pick.map(u => { const r = recordOf(u), ref = referenceFor(u, r, peers()), model = join(outDir, 'r1', safe(u.id) + '.jpg'); return { name: u.name, photo: ref && ref.kind !== '항공 사진' ? ref.file : null, model: existsSync(model) ? model : null, status: r.status, color: r.status.startsWith('맞음') ? '#7fd17f' : r.status.startsWith('다름') ? '#ff9f6b' : '#aaa' }; });
  const last = r => { for (let k = rounds; k >= 1; k--) { const f = join(outDir, 'r' + k, safe(r.id) + '.jpg'); if (existsSync(f)) return f; } return null; };
  for (const [i, row] of sheetRows.entries()) row.model = last(pick[i]) ?? row.model;
  await contactSheet(sheetRows, join(LOOKS, `${zone}-sheet.jpg`));
}
console.log(JSON.stringify({ ...table, 건물별: undefined, 연결의심: suspects.map(x => x.name), 빠진: table.빠진.slice(0, 10), 사진없는건물: noPhoto.slice(0, 40), 사진없는건물수: noPhoto.length }, null, 1));
process.exit(table.빠진수 ? 1 : 0);
