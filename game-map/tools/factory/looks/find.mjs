// 사진 찾기(단계 1·2의 재료): 명소마다 출처를 차례로 돌며 사진 후보를 받아 F/looks/<명소id>/ 에 둔다.
//   node tools/factory/looks/find.mjs --zone cheongnyangni [--limit N] [--only id,id] [--tries 0|1|2]
// 출처 차례: 기존 캐시 → 위키데이터 P18 → 위키미디어 공용(좌표·이름·분류) → 한국어 위키백과 → KartaView·Panoramax → 기관 공식 누리집. 못 찾은 곳은 webfind.mjs(웹 검색)가 이어받는다.
// 사진은 캐시에만 두고 저장소와 지도에 넣지 않는다. 출처 주소, 저작자, 이용허락, 찍은 곳·날짜는 meta.json에 남는다.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { F, LOOKS, args, core, http, meters, readJson, safe, saveImage, sha, writeJson } from './lib.mjs';
import * as S from './sources.mjs';
import { buildUnits } from './units.mjs';

const isPhotoTitle = t => /\.(jpe?g|png)$/iu.test(t) && !/(logo|map|locator|flag|icon|symbol|emblem|svg|diagram|plan)/iu.test(t);
const MAX = 5, WEIGHT = { existing: 100, wikidata: 90, commons: 70, 'commons-name': 60, wikipedia: 80, panoramax: 55, kartaview: 50, official: 65, web: 40 };
export const folder = unit => join(LOOKS, safe(unit.id));
export const metaOf = unit => readJson(join(folder(unit), 'meta.json'), { id: unit.id, photos: [], tried: [] });

/** 구역의 위키데이터(P18·공식 누리집): 좌표 상자 한 번. 결과는 캐시된다. */
export async function zoneWikidata(units, deps) {
  const lats = units.map(u => u.lat), lons = units.map(u => u.lon), south = Math.min(...lats) - .003, north = Math.max(...lats) + .003, west = Math.min(...lons) - .003, east = Math.max(...lons) + .003, out = new Map();
  // 큰 상자는 서버가 시간 초과로 거절하므로 0.03도(약 3km) 칸으로 나눠 부른다. 칸마다 실패해도 나머지는 이어간다.
  for (let s = south; s < north; s += .03) for (let w = west; w < east; w += .03) {
    try { for (const item of await S.wikidataBox({ south: s, north: Math.min(north, s + .03), west: w, east: Math.min(east, w + .03) }, deps)) out.set(item.id, item); } catch (error) { console.error('위키데이터 칸 실패:', error.message); }
  }
  return [...out.values()];
}

/** 구역의 공용 사진 좌표: 0.004도(약 400m) 칸마다 좌표 상자 질의 한 번. 명소마다 반경 질의를 하지 않아 호출이 크게 준다. */
export async function zoneCommons(units, deps) {
  const lats = units.map(u => u.lat), lons = units.map(u => u.lon), S0 = Math.min(...lats) - .002, N0 = Math.max(...lats) + .002, W0 = Math.min(...lons) - .002, E0 = Math.max(...lons) + .002, step = .004, out = new Map();
  for (let s = S0; s < N0; s += step) for (let w = W0; w < E0; w += step) {
    if (!units.some(u => u.lat > s - .0008 && u.lat < s + step + .0008 && u.lon > w - .0008 && u.lon < w + step + .0008)) continue;
    try { for (const g of S.parseGeo(await http(S.bboxUrl((s + step).toFixed(5), w.toFixed(5), s.toFixed(5), (w + step).toFixed(5)), { deps }))) out.set(g.title, g); } catch (error) { console.error('공용 칸 실패:', String(error.message).slice(0, 80)); }
  }
  return [...out.values()];
}

/** 후보 목록(내려받기 전). tried에는 출처마다 무엇을 어떻게 찾았고 몇 개 나왔는지 적는다. */
export async function candidatesFor(unit, ctx, tries = 0, deps = {}) {
  const out = [], tried = [], note = (source, query, n, error) => tried.push({ source, query, found: n, ...(error ? { error } : {}) });
  const guard = async (source, query, run) => { try { const list = await run(); note(source, query, list.length); return list; } catch (error) { note(source, query, 0, String(error.message).slice(0, 80)); return []; } };
  const names = unit.names.slice(0, tries ? 4 : 2), at = { lat: unit.lat, lon: unit.lon };
  const known = ctx.existing?.get(unit.id) ?? []; for (const p of known) out.push({ source: 'existing', url: null, file: p.path, page: p.page ?? null, title: p.title ?? null, license: p.license ?? null, author: p.author ?? null });
  note('existing', unit.id, known.length);
  // (a) 위키데이터
  const wd = S.nearWikidata(unit, ctx.wikidata ?? []), titles = [];
  for (const { item } of wd) for (const image of item.images.slice(0, 2)) titles.push({ title: 'File:' + image, source: 'wikidata' });
  note('wikidata', `${wd.length}곳`, titles.length);
  // (b) 공용
  const radius = tries ? 200 : 70, geo = ctx.commonsGeo ? await guard('commons-geo', `${at.lat},${at.lon} r=${radius} (구역 상자 질의)`, async () => ctx.commonsGeo.map(g => ({ ...g, dist: meters(g, at) })).filter(g => g.dist <= radius).sort((a, b) => a.dist - b.dist)) : await guard('commons-geo', `${at.lat},${at.lon} r=${radius}`, async () => S.parseGeo(await http(S.geoUrl(at.lat, at.lon, radius), { deps })));
  for (const g of geo.slice(0, 8)) titles.push({ title: g.title, source: 'commons', dist: g.dist, lat: g.lat, lon: g.lon });
  const withInfo = {};
  for (const name of names) {
    if (!tries && geo.length >= 2) continue;
    const q = `${name} 서울`; const found = await guard('commons-name', q, async () => { const info = S.parseInfo(await http(S.searchInfoUrl(q, 6), { deps })); Object.assign(withInfo, info); return Object.keys(info).filter(isPhotoTitle).map(title => ({ title })); });
    for (const f of found) if (core(f.title).includes(core(name).slice(0, 4)) || tries) titles.push({ title: f.title, source: 'commons-name' });
    if (!tries || name !== names[0]) continue;
    const cat = await guard('commons-category', name, async () => S.parseMembers(await http(S.memberUrl(name), { deps })));
    for (const f of cat.slice(0, 6)) titles.push({ title: f.title, source: 'commons-name' });
  }
  // (c) 위키백과
  for (const name of names.slice(0, tries ? 3 : 1)) {
    const pages = await guard('wikipedia', name, async () => S.parseWikipedia(await http(S.wikipediaUrl(name), { deps })));
    for (const p of pages) if (core(p.article).includes(core(name).slice(0, 4)) || core(name).includes(core(p.article)) || (p.lat && meters(p, at) < 500)) titles.push({ title: p.image, source: 'wikipedia' });
  }
  const uniq = [...new Map(titles.map(t => [t.title, t])).values()], missingInfo = uniq.filter(t => !withInfo[t.title]);
  if (uniq.length) { let info = { ...withInfo }; try { if (missingInfo.length) Object.assign(info, await S.commonsInfo(missingInfo.map(t => t.title), deps)); } catch (error) { note('commons-info', `${uniq.length}장`, 0, String(error.message).slice(0, 80)); } for (const t of uniq) { const i = info[t.title]; if (i?.url && /^image\/(jpeg|png)/u.test(i.mime ?? '') && (i.w ?? 1000) >= 480) out.push({ ...t, ...i, url: i.url }); } }
  // (d) 길에서 찍은 공개 사진
  for (const [source, url, parse] of [['panoramax', S.panoUrl(at.lat, at.lon), S.parsePanoramax], ['kartaview', S.kartaUrl(at.lat, at.lon, 90), S.parseKarta]]) {
    const list = await guard(source, `${at.lat},${at.lon}`, async () => S.facingPhotos(unit, parse(await http(url, { deps }))).slice(0, 2)); for (const p of list) out.push({ ...p, source });
  }
  // (e) 공식 누리집
  if (out.length < 3) for (const site of [...new Set([...S.officialSites(unit, F), ...wd.map(w => w.item.site).filter(Boolean)])].slice(0, 2)) {
    const list = await guard('official', site, () => S.officialPhotos(site, deps)); for (const p of list.slice(0, 4)) out.push({ ...p, source: 'official', title: p.title });
  }
  for (const c of out) c.score = (WEIGHT[c.source] ?? 30) - (c.dist ?? 0) * .1 + (c.strong ? 5 : 0);
  return { list: out.sort((a, b) => b.score - a.score), tried };
}

/** 후보를 내려받아 meta.json에 적는다. 이미 받은 사진은 다시 받지 않는다. */
export async function download(unit, list, tried, deps = {}) {
  const dir = folder(unit), meta = metaOf(unit), have = new Set(meta.photos.map(p => p.url ?? p.file));
  mkdirSync(dir, { recursive: true });
  for (const c of list) {
    if (meta.photos.length >= MAX) break; const key = c.url ?? c.file; if (have.has(key)) continue;
    const name = String(meta.photos.length + 1).padStart(2, '0') + '.jpg', file = join(dir, name);
    if (c.file) { if (!existsSync(c.file)) continue; copyFileSync(c.file, file); meta.photos.push({ file: name, source: c.source, url: null, page: c.page, title: c.title, author: c.author, license: c.license }); have.add(key); continue; }
    const store = join(LOOKS, '.img', sha(c.url) + '.jpg');
    if (!existsSync(store)) { try { const { bytes } = await http(c.url, { kind: 'file', deps, gap: 1000 }); const size = saveImage(bytes, store); if (!size || size.w < 400) continue; } catch { continue; } }
    copyFileSync(store, file); have.add(key);
    meta.photos.push({ file: name, source: c.source, url: c.url, page: c.page ?? c.url, title: c.title ?? null, author: c.author ?? null, license: c.license ?? null, taken: c.taken ?? null, lat: c.lat ?? null, lon: c.lon ?? null, heading: Number.isFinite(c.heading) ? c.heading : null, dist: c.dist ?? null });
  }
  meta.tried = [...(meta.tried ?? []).filter(t => t.round !== (deps.round ?? 0)), ...tried.map(t => ({ ...t, round: deps.round ?? 0 }))]; meta.id = unit.id; meta.ids = unit.ids; meta.name = unit.name; writeJson(join(dir, 'meta.json'), meta); return meta;
}

/** 기존 캐시(landmarks/references.json)에서 건물이 확인된 사진. */
export function existingPhotos() {
  const out = new Map(), file = join(F, 'landmarks/references.json'); if (!existsSync(file)) return out;
  const bundle = JSON.parse(readFileSync(file, 'utf8')); for (const r of Array.isArray(bundle) ? bundle : bundle.items ?? []) {
    if (!r.file || r.oldLook || r.state === 'unused' || r.sightFirst === false || r.sameBuilding?.ok !== true) continue; const path = join(F, 'landmarks', r.file); if (!existsSync(path)) continue;
    (out.get(r.landmark) ?? out.set(r.landmark, []).get(r.landmark)).push({ path, page: r.source ?? r.page ?? null, title: r.title ?? null, license: r.license ?? null, author: r.author ?? null });
  }
  return out;
}

export async function findAll(units, { tries = 0, log = console.log, deps = {} } = {}) {
  const ctx = { wikidata: await zoneWikidata(units, deps), existing: existingPhotos() }, result = new Map();
  for (const [i, unit] of units.entries()) {
    const have = metaOf(unit); if (have.photos.length >= 3 && !tries) { result.set(unit.id, have); continue; }
    const { list, tried } = await candidatesFor(unit, ctx, tries, deps), meta = await download(unit, list, tried, { ...deps, round: tries });
    result.set(unit.id, meta); log(`[찾기 ${i + 1}/${units.length}] ${unit.name}: ${meta.photos.length}장 (${[...new Set(meta.photos.map(p => p.source))].join(',') || '없음'})`);
  }
  return result;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const o = args(), { units } = buildUnits(o.zone); let pick = units; if (o.only) pick = pick.filter(u => o.only.split(',').some(id => u.ids.includes(id) || u.key.includes(id))); if (o.limit) pick = pick.slice(0, +o.limit);
  const result = await findAll(pick, { tries: +(o.tries ?? 0) }); const count = {}; for (const m of result.values()) for (const p of m.photos) count[p.source] = (count[p.source] ?? 0) + 1;
  console.log(JSON.stringify({ 명소단위: pick.length, 사진있음: [...result.values()].filter(m => m.photos.length).length, 출처별사진: count }));
}
