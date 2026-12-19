// 명소 사진 단계 전체: 명령 하나로 구역의 명소마다 폴백 사다리를 끝까지 내려가 모형의 생김새(looks)를 채우고 사진과 대조한다.
//   node tools/factory/looks/run.mjs --zone <구역> [--limit N] [--only id,id] [--rounds 3] [--fresh]
// 순서: 사진 찾기(find·webfind) → 사진 읽기(read) → 단계 3 같은 단지·기관 → 단계 4 항공 사진 → 단계 5 정본 기록 → 단계 6 비슷한 명소 → 단계 7 클래스 → 대조(compare, 최대 3번).
// 중간에 멈춰도 이어서 한다(F/looks/<구역>.state.json). 다시 돌리면 5~7단계로 채운 항목부터 1단계를 새로 시도한다.
// 산출: F/looks/<구역>.looks.json(instances.mjs가 읽는 생김새) · <구역>.record.json(항목마다 단계와 자료, 서버 기록용) · <구역>.json(결과 표) · <구역>-sheet.jpg(대조 그림 한 장).
// 종료 코드: 모형이 없거나 빈 항목이 남은 명소가 하나라도 있으면 0이 아니다. 사진이 없다는 이유로는 막지 않고 이름을 출력한다.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LOOKS, F, args, meters, readJson, safe, writeJson } from './lib.mjs';
import { ITEMS, ITEM_LABEL, STEPS, lookFromItems } from './schema.mjs';
import { buildUnits } from './units.mjs';
import { candidatesFor, download, existingPhotos, metaOf, zoneWikidata } from './find.mjs';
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
const pool = async (jobs, size, work) => { let next = 0; await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, async () => { while (next < jobs.length) await work(jobs[next++]); })); };

let { units, guided, total, lost } = buildUnits(zone);
const pick = (() => {
  let list = [...units].sort((a, b) => (a.generic - b.generic) || (a.rank - b.rank) || b.areaM2 - a.areaM2);
  if (o.only) list = list.filter(u => o.only.split(',').some(id => u.ids.includes(id) || u.key.includes(id)));
  return o.limit ? list.slice(0, +o.limit) : list;
})();
const recordOf = u => state.records[u.id] ??= { id: u.id, ids: u.ids, tries: 0, items: {}, photos: [] };
const unitById = new Map(units.map(u => [u.id, u]));
const ledger = loadLedger(zone, units), rep = new Map();
for (const u of units) if (u.group?.startsWith('apt:')) { const cur = rep.get(u.group); if (!cur || u.areaM2 > cur.areaM2) rep.set(u.group, u); }
const isGroupFollower = u => u.group?.startsWith('apt:') && rep.get(u.group)?.id !== u.id;

// ── 명소와 건물을 잇는 번호가 바뀐 명소: 건물에 붙은 결과(단계 3~7, 항공, 대조)만 버리고 사진과 사진에서 읽은 값은 명소 id로 그대로 둔다 ──
for (const u of pick) { const r = recordOf(u); if (r.key && r.key !== u.key) { for (const [name, item] of Object.entries(r.items)) if (item.step >= 3) delete r.items[name]; for (const item of Object.values(r.items)) delete item.compare; r.compare = null; r.aerialDone = r.hasAerial = false; r.done = false; r.relinked = r.relinkFailed = null; r.keyChanged = { from: r.key, to: u.key }; log(`[건물 번호 바뀜] ${u.name}: ${r.key} → ${u.key}, 건물에 붙은 결과를 다시 한다`); } r.key = u.key; }

// ── 되풀이: 5~7단계로 채운 항목을 지우고 1단계부터 다시 ──
for (const u of pick) { const r = recordOf(u); if (Object.values(r.items).some(i => i.step >= 5) && r.done) { for (const [name, item] of Object.entries(r.items)) if (item.step >= 5 && !(name === 'roof' && item.step === 4)) delete r.items[name]; r.tries++; r.found = r.webDone = false; r.done = false; r.read = r.read === 'group' ? false : r.read; r.retried = true; } }

// ── 1. 사진 찾기 ──
log(`명소 ${total}곳 · 건물 ${units.length} · 손 모형 ${guided.length} · 이번에 ${pick.length}건물`);
const ctx = { wikidata: await zoneWikidata(units, {}), existing: existingPhotos() };
await pool(pick.map((u, i) => [u, i]), 3, async ([u, i]) => {
  const r = recordOf(u); if (r.found || isGroupFollower(u) && !u.generic) return;
  const { list, tried } = await candidatesFor(u, ctx, r.tries), meta = await download(u, list, tried, { round: r.tries }); r.found = true; r.photoCount = meta.photos.length; save();
  log(`[찾기 ${i + 1}/${pick.length}] ${u.name}: ${meta.photos.length}장`);
});
{ const none = pick.filter(u => !recordOf(u).webDone && !isGroupFollower(u) && metaOf(u).photos.length < 2); await webFind(none, { round: recordOf(none[0] ?? pick[0]).tries, log }); for (const u of none) recordOf(u).webDone = true; save(); }

// ── 2. 사진 읽기 (단계 1·2) ──
const near = u => units.filter(v => v.id !== u.id && !v.generic && meters(u, v) < 150).slice(0, 6).map(v => v.name);
const toRead = pick.filter(u => { const r = recordOf(u), m = metaOf(u); return !isGroupFollower(u) && m.photos.length && (!r.read || m.photos.length > (r.readCount ?? 0)); });
const batches = []; for (let i = 0; i < toRead.length; i += 3) batches.push(toRead.slice(i, i + 3));
await pool(batches, 4, async group => {
  const entries = group.map(unit => ({ unit, near: near(unit), photos: metaOf(unit).photos.slice(0, 4).map(p => ({ ...p, rel: `${safe(unit.id)}/${p.file}` })) }));
  let result; try { result = await readBatch(entries, { label: 'read' }); } catch (error) { log('읽기 실패: ' + error.message.slice(0, 100)); return; }
  for (const { unit, photos } of entries) {
    const r = recordOf(unit), got = result.get(unit.key); if (!got) continue;
    r.photos = got.photos; r.readCount = metaOf(unit).photos.length; r.read = true; r.wrong = got.wrong; r.dropped = got.dropped;
    for (const [name, item] of Object.entries(got.items)) if (!r.items[name] || item.step < r.items[name].step || r.items[name].step >= 5) r.items[name] = item;
    log(`[읽음] ${unit.name}: 사진 ${photos.length}장, 항목 ${Object.keys(got.items).length}개${got.wrong ? ' · 건물 연결 의심' : ''}`);
  }
  save();
});

// ── 연결 의심: 사진에서 센 층수가 지도 건물의 층수와 3층 넘게 다른 명소는 생김새를 채우지 않고 이름만 모은다(다시 잇는 담당에게 넘긴다) ──
for (const u of pick) {
  const r = recordOf(u), seen = r.wrong?.floorsSeen ?? r.photos.filter(p => p.same === 'yes' && p.floorsSeen).map(p => p.floorsSeen).sort((a, b) => b - a)[0];
  r.suspect = seen && u.floors && Math.abs(seen - u.floors) >= 3 || r.wrong ? { floorsSeen: seen ?? null, mapFloors: u.floors, why: r.wrong?.why ?? `사진의 ${seen}층과 지도 건물의 ${u.floors}층이 다르다` } : null;
  if (r.suspect) log(`[연결 의심] ${u.name}: 지도 ${u.floors}층, 사진 ${seen ?? '?'}층`);
}
save();

// ── 3. 같은 단지·캠퍼스·기관(단계 3) ──
const peers = () => units.filter(u => state.records[u.id]).map(u => ({ unit: u, record: state.records[u.id] }));
for (const u of pick) fromGroup(u, recordOf(u), peers());
// 같은 단지 아파트 다른 동은 대표 동의 값을 단계 3으로 가져온다(대표가 사진을 읽은 뒤).
// ── 4. 항공 사진 ──
{
  const need = pick.filter(u => { const r = recordOf(u); return !r.aerialDone && ['wallColor', 'window', 'wallFinish'].some(n => !r.items[n]); });
  if (need.length) {
    const crops = aerialCrops(need, PY, zone), ready = need.filter(u => crops.get(u.key)), groups = []; for (let i = 0; i < ready.length; i += 4) groups.push(ready.slice(i, i + 4));
    for (const u of need) { recordOf(u).aerialDone = true; recordOf(u).hasAerial = !!crops.get(u.key); }
    await pool(groups, 4, async group => {
      let got; try { got = await readAerial(group.map(unit => ({ unit, rel: `${safe(unit.id)}/aerial.jpg` }))); } catch (error) { log('항공 읽기 실패: ' + error.message.slice(0, 100)); return; }
      for (const unit of group) { const r = recordOf(unit); for (const [name, item] of Object.entries(got.get(unit.key) ?? {})) if (!r.items[name]) r.items[name] = item; log(`[항공] ${unit.name}: ${Object.keys(got.get(unit.key) ?? {}).join(',') || '읽은 것 없음'}`); }
      save();
    });
  }
  for (const u of pick) { const r = recordOf(u); if (existsSync(join(LOOKS, safe(u.id), 'aerial.jpg'))) r.hasAerial = true; }
}

// ── 5·6·7 정본 기록, 비슷한 명소, 클래스 ──
for (const u of pick) fromLedger(u, recordOf(u), ledger.get(u.key) ?? {});
for (const u of pick) fromNeighbors(u, recordOf(u), peers());
for (const u of pick) { fromClass(u, recordOf(u)); recordOf(u).done = true; }
save();

// ── 대조(최대 3번) ──
const buildMade = looksNow => instances(zone, { looks: looksNow }).made;
const outDir = join(LOOKS, '.compare', zone);
let targets = pick.filter(u => !recordOf(u).suspect).map(u => { const r = recordOf(u), ref = referenceFor(u, r, peers()); return ref && ITEMS.some(n => n !== 'roof' && isObserved(r.items[n])) ? { unit: u, record: r, ref } : null; }).filter(Boolean);
for (let round = 1; round <= rounds && targets.length; round++) {
  const { changed, judged } = await compareRound({ targets, build: buildMade, outDir, round, log });
  log(`[대조 ${round}회차] 판정 ${judged}건, 고친 항목 ${changed}개`);
  targets = targets.filter(t => wrongItems(t.record).length && round < rounds); save();
  if (!changed) break;
}

// ── 상태와 결과 ──
const final = new Map(), rows = [], missing = [];
for (const u of pick) {
  const r = recordOf(u), wrong = wrongItems(r), bad = ledgerCheck(u, r), observed = ITEMS.filter(n => n !== 'roof' && isObserved(r.items[n]));
  const judged = ITEMS.some(n => r.items[n]?.compare), empty = ITEMS.filter(n => !r.items[n]);
  r.status = r.suspect ? '연결 의심' : wrong.length || bad.length ? `다름(${[...wrong, ...bad.map(b => b.item)].map(n => ITEM_LABEL[n.item ?? n] ?? n).filter((x, i, a) => a.indexOf(x) === i).join('·')})` : judged ? '맞음' : observed.length ? '미대조(본 값 있음)' : '기록으로 채움';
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
const table = { zone, at: new Date().toISOString(), 명소: total, 건물: units.length, 손모형: guided.length, 이번건물: pick.length, 빠진수: missing.length + lost.length, 빠진: [...missing, ...lost], 연결의심: suspects, 상태: statusCount, 단계표: stepTable(recs), 출처별사진: bySource, 사진없는건물: noPhoto, 호출: { 이번: callsMade(), 기록합계: callsLogged() }, 건물별: recs.map(r => ({ id: r.id, ids: r.ids, name: r.name, status: r.status, 근거: r.kindOfEvidence, 항목: Object.fromEntries(ITEMS.map(n => [n, { 단계: r.items[n].step, 자료: r.items[n].from?.page ?? r.items[n].from?.source ?? r.items[n].from?.peer ?? r.items[n].from?.kind }])) })) };
writeJson(join(LOOKS, `${zone}.json`), table);
{
  const sheetRows = pick.map(u => { const r = recordOf(u), ref = referenceFor(u, r, peers()), model = join(outDir, 'r1', safe(u.id) + '.jpg'); return { name: u.name, photo: ref && ref.kind !== '항공 사진' ? ref.file : null, model: existsSync(model) ? model : null, status: r.status, color: r.status.startsWith('맞음') ? '#7fd17f' : r.status.startsWith('다름') ? '#ff9f6b' : '#aaa' }; });
  const last = r => { for (let k = rounds; k >= 1; k--) { const f = join(outDir, 'r' + k, safe(r.id) + '.jpg'); if (existsSync(f)) return f; } return null; };
  for (const [i, row] of sheetRows.entries()) row.model = last(pick[i]) ?? row.model;
  await contactSheet(sheetRows, join(LOOKS, `${zone}-sheet.jpg`));
}
console.log(JSON.stringify({ ...table, 건물별: undefined, 연결의심: suspects.map(x => x.name), 빠진: table.빠진.slice(0, 10), 사진없는건물: noPhoto.slice(0, 40), 사진없는건물수: noPhoto.length }, null, 1));
process.exit(table.빠진수 ? 1 : 0);
