// 서울 구역을 광주 기준판과 비교한다(B1~B6). 결과: F/baseline/<구역>.json. 종료 코드는 cli.mjs가 정한다.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { subjectName } from '../../../src/mapped/subject-name.js';
import { city, loadTileScene, makeSettingsDir, regionOf, regionPlaces } from './data.mjs';
import { baselineFile, BASE_TILES } from './build.mjs';
import { closestCrossings } from './crossings.mjs';
import { here, openMap, root, start } from './lib.mjs';
import { pictureFile, shotsInRegion } from './metrics.mjs';
import { buildingItems, layerMeans, partNames, partRatios, zoneTiles } from './tiles.mjs';
import { pairSheet, shootTarget, targetAt } from './shoot.mjs';
import { replacedIn } from './replaced.mjs';
import { createHash } from 'node:crypto';
import { checkAgainst, loadThresholds, looser } from './thresholds.mjs';
import { kinds, middleOf, pickKinds } from './kinds.mjs';
import { frontViews, targetOfBuilding } from './shoot.mjs';

// 공유 캐시: 다른 모듈(layers, landmarks, agents)이 쓰는 같은 폴더. FACTORY_DIR로 바꾼다.
export const F = (process.env.FACTORY_DIR ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory')).replace(/\/?$/, '/');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const cityOfZone = (zone, area, settingsDir) => { for (const id of ['seoul', 'gwangju']) { const c = city(id, { area, settingsDir }); if (c.regions.some(r => r.id === zone)) return c; } throw new Error('구역 없음: ' + zone); };
const stops = new Set(['버스정류장', '공원', '다리', '바위']);

/** B1: 층별 자료량. 건물 300채 이상 조각의 평균이 광주 평균 이상이어야 한다(그린 비율 0.98 이상). */
function b1(c, base, ids, drop, T) {
  const { means, big } = layerMeans(c, ids, drop), report = existsSync(F + 'layers/report.json') ? json(F + 'layers/report.json') : null;
  const drawn = layer => { const v = ids.map(id => report?.tiles?.[id]?.[layer]?.drawn).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const absent = new Map((report?.absent ?? []).map(a => [a.layer, a.found === 0]));
  const items = [], all = [];
  for (const [layer, want] of Object.entries(base.cityMeans)) {
    const value = means[layer] ?? 0, d = drawn(layer), lowDrawn = d != null && d < T.b1.drawnMin, empty = absent.get(layer) === true;
    const ok = !lowDrawn && (value >= want * T.b1.meanRatioMin || empty);
    all.push({ layer, want, value, drawn: d, ok });
    if (!ok) items.push({ layer, want, value, drawn: d, cause: '자료를 안 읽음' });
  }
  return { ok: !items.length, big, tiles: ids.length, layers: all.length, items };
}

/** B2: 건물 항목. */
function b2(c, base, ids, T) {
  const v = buildingItems(c, ids), items = [];
  for (const k of ['use', 'structure', 'approved', 'floors']) if (v[k] < base.buildings[k] * T.b2.itemRatioMin) items.push({ item: k, want: base.buildings[k], value: v[k], cause: '값이 빔' });
  if (v.estimatedHeight > base.buildings.estimatedHeight * T.b2.estimatedHeightRatioMax) items.push({ item: 'estimatedHeight', want: base.buildings.estimatedHeight, value: v.estimatedHeight, cause: '값이 빔' });
  return { ok: !items.length, value: v, items };
}

/** B4: 부품이 붙은 비율. 같은 용도·층수 묶음(양쪽 10채 이상)에서 기준판 이상. */
function b4(c, base, ids, T) {
  const seoul = partRatios(c, ids), items = [];
  let compared = 0;
  for (const [group, ref] of Object.entries(base.parts)) {
    const got = seoul[group];
    if (!got || got.n < T.b4.groupMinBuildings || ref.n < T.b4.groupMinBuildings) continue;
    compared++;
    for (const part of partNames) if (got[part] + 1e-9 < ref[part] * T.b4.partRatioMin) items.push({ group, part, want: ref[part], value: got[part], n: got.n, cause: '규칙이 부품을 안 붙임' });
  }
  return { ok: !items.length, groups: compared, items };
}

/** 모형 해시: 전용 모형을 그리는 지도 코드 파일의 내용. 판정이 이 해시와 같아야 통과한다. 설정으로 만든 건물은 F/publish/hashes.json의 값을 쓴다. */
const modelFiles = { '터미널': ['street-buildings/terminal-plan.js', 'street-buildings/terminal-mesh.js', 'street-buildings/terminal-materials.js'], '병원': ['street-buildings/chamjoeun-hospital.js'], '지에이타워': ['street-buildings/ga-tower.js', 'street-buildings/ga-tower-materials.js'], 'N서울타워': ['street-buildings/namsan-tower.js'], '한옥': ['hanok.js', 'old-town.js'], '한옥 전각': ['hanok.js', 'old-town.js'], '서울 명소 모형': ['seoul-landmarks.js'] };
const modelHash = reason => createHash('sha256').update((modelFiles[reason] ?? []).map(f => readFileSync(join(root, 'game-map/src/world-real', f), 'utf8')).join('\n')).digest('hex').slice(0, 12);

/** B5: 명단의 건물은 전용 모형이든 설정이든 사진 판정을 통과해야 한다. 판정의 해시가 지금 모형·발행본과 같아야 한다. */
function b5(c, zone, ids, T) {
  const region = regionOf(c, zone), list = new Map();
  for (const r of shotsInRegion(region)) if (!stops.has(r.kind)) list.set(subjectName(r.name), r.name);
  // 명단: landmarks 모듈의 list.json(items[].zone이 이 구역인 것). 구역 범위의 명소 줄과 합친다.
  const file = F + 'landmarks/list.json';
  if (existsSync(file)) for (const row of json(file).items ?? []) if (row.zone === zone && row.name) list.set(subjectName(row.name), row.name);
  const modelled = new Map();
  for (const id of ids) { const { names, why } = replacedIn(loadTileScene(c, id), { grid: c.index.grid, seoulCity: c.id === 'seoul' }); for (const [bid, n] of names) modelled.set(subjectName(n), why.get(bid)); }
  const judged = existsSync(F + 'agents/judgements.jsonl') ? readFileSync(F + 'agents/judgements.jsonl', 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  const published = existsSync(F + 'publish/hashes.json') ? json(F + 'publish/hashes.json') : {};
  const items = [];
  for (const [key, name] of list) {
    const status = modelled.has(key) ? 'model' : published[name] ? 'settings' : 'none', want = status === 'model' ? modelHash(modelled.get(key)) : published[name];
    if (status === 'none') { items.push({ name, status, cause: '명소가 남음', detail: '전용 모형도 설정도 없음' }); continue; }
    const mine = judged.filter(j => subjectName(j.landmark) === key && j.zone === zone);
    const pass = mine.filter(j => j.verdict === 'pass');
    if (T.b5.requireJudgement && !pass.length) items.push({ name, status, cause: '명소가 남음', detail: mine.length ? '판정이 통과가 아님' : '사진 판정 없음(코드 모형도 판정이 있어야 한다)' });
    else if (T.b5.requireSameHash && !pass.some(j => j.settings === want)) items.push({ name, status, cause: '명소가 남음', detail: `판정의 해시가 지금 ${status === 'model' ? '모형' : '발행본'}(${want})과 다름` });
  }
  return { ok: !items.length, named: list.size, withModel: [...list.keys()].filter(k => modelled.has(k)).length, judgements: judged.length, items };
}

/** B3: 촬영 지점마다 주인공과 그림. 주인공은 브라우저로 본다. */
async function b3(app, c, zone, browser, T) {
  const region = regionOf(c, zone), places = regionPlaces(c, region), shots = shotsInRegion(region);
  const noPicture = places.filter(p => !existsSync(join(root, 'public/places', pictureFile(c.id, p) + '.webp')));
  const items = noPicture.map(p => ({ name: p.name, kind: p.kind, cause: '그림이 나쁨', detail: '장소 그림 파일 없음' }));
  const out = { shots: shots.length, places: places.length, picturesMissing: noPicture.length };
  if (!browser) return { ok: items.length ? false : null, ...out, state: items.length ? undefined : '대기: 주인공은 --browser로 본다', items };
  const common = new Set(['우체국', '행정복지센터', '도서관', '문화센터', '가족센터', '체육관', '박물관', '미술관', '공연장', '보건진료소', '보건지소', '복지회관', '회관', '마을회관', '종교시설', '명소', '기념물', '문화유산', '성곽']);
  const sample = shots.length > 60 ? shots.filter((_, i) => i % Math.ceil(shots.length / 60) === 0) : shots;
  let withSubject = 0, plain = 0;
  for (const s of sample) {
    const { page, errors } = await openMap(app, { ...(c.id === 'seoul' && { city: 'seoul' }), spot: `${s.latitude},${s.longitude}`, name: s.name, kind: s.kind, light: 'day' }, { wait: 1800 });
    const subject = await page.evaluate(() => window.__subject?.() ?? null);
    await page.close();
    if (subject?.kind && subjectName(subject.name) === subjectName(s.name)) { withSubject++; if (!stops.has(s.kind) && common.has(subject.kind) && !(s.kind === '서울공공건물')) { plain++; items.push({ name: s.name, kind: s.kind, cause: '명소가 남음', detail: `공통 현관(${subject.kind})으로 찍힘` }); } }
    else items.push({ name: s.name, kind: s.kind, cause: '명소가 남음', detail: '주인공 없음', subject });
  }
  return { ok: !items.length, ...out, sampled: sample.length, withSubject, commonEntrance: plain, items };
}

/** B6: 같은 구도 화면. 구역에서 기준과 가장 닮은 건널목 여섯 곳과, 종류별(주택·공동주택·상가·업무·공공·한옥) 한 채 이상을 찍어 광주 그림과 나란히 둔다.
 *  판정은 만들지 않은 쪽이 한다. */
async function b6(app, c, base, zone, ids, dir, T, crossings) {
  const sheets = [], missing = [], ref = base.pictures.filter(p => p.file).map(p => ({ ...p, file: join(root, p.file) }));
  const spots = closestCrossings(c, ids, base.profile, T.b6.crossings).slice(0, crossings ?? T.b6.crossings);
  for (const [i, spot] of spots.entries()) {
    const target = targetAt(c, spot.tile, spot.at);
    if (!target) continue;
    const { pictures } = await shootTarget(app, c, target, `${zone}-cross${i + 1}`, join(dir, 'pictures'));
    const tile = BASE_TILES[i % BASE_TILES.length], left = ref.filter(p => p.id.startsWith(tile + '-'));
    sheets.push({ kind: 'crossing', spot: { tile: spot.tile, at: spot.at, profile: { buildings: spot.buildings, width: +spot.width.toFixed(1), shop: +spot.shop.toFixed(2), home: +spot.home.toFixed(2), tall: +spot.tall.toFixed(2) }, score: +spot.score.toFixed(2), target }, against: tile,
      sheet: await pairSheet(left, pictures, join(dir, `${zone}-cross${i + 1}-vs-${tile}.jpg`), ['광주 ' + tile, '서울 ' + zone + ' ' + (i + 1)]), cameras: pictures.map(p => ({ id: p.id, camera: p.camera, clock: p.clock })) });
  }
  const picks = pickKinds(c, ids, regionOf(c, zone));
  for (const k of T.b6.kindsRequired) {
    const list = picks[k] ?? [], reference = base.kinds?.[k], pick = list[middleOf(list)];
    if (!pick) { missing.push({ kind: k, label: kinds[k], cause: '구역 건물 자료에 이 종류가 없음' }); continue; }
    if (!reference) { missing.push({ kind: k, label: kinds[k], cause: '광주 기준판에 이 종류가 없음' }); continue; }
    const target = targetOfBuilding(c, pick.tile, pick.data, pick.item, pick.name);
    target.views = frontViews(target);
    const { pictures } = await shootTarget(app, c, target, `${zone}-kind-${k}`, join(dir, 'pictures'), { only: ['day', 'night'] });
    sheets.push({ kind: k, label: kinds[k], target, against: reference.samples.find(x => x.id === reference.reference).target, samples: list.length, sheet: await pairSheet(ref.filter(p => p.sample === reference.reference), pictures, join(dir, `${zone}-kind-${k}.jpg`), ['광주 ' + kinds[k], '서울 ' + kinds[k]]), cameras: pictures.map(p => ({ id: p.id, camera: p.camera, clock: p.clock })) });
  }
  return { ok: null, state: '대기: 만들지 않은 에이전트가 시트를 보고 판정', crossingsShot: spots.length, crossingsRequired: T.b6.crossings, sheets, missing };
}

/** 구역 하나를 기준판과 견준다. 결과를 파일에 쓰고 돌려준다. */
export async function compareZone(zone, { tiles, out, browser = false, pictures = false, drop = [], crossings, area, settings, publicDir } = {}) {
  // 새 건물 설정 반영: 공장 모양 결정(F/shape)을 발행 폴더 모양으로 모아 지도와 같은 함수로 건다. 그림은 설정을 읽는 지도(publicDir)로 찍는다.
  const settingsDir = settings ? makeSettingsDir(F + 'shape', tiles ?? zoneTiles(cityOfZone(zone, area), zone), join(out ?? F + 'baseline/', 'settings-' + zone)) : undefined;
  const base = json(baselineFile), c = cityOfZone(zone, area, settingsDir), ids = tiles ?? zoneTiles(c, zone);
  const dir = out ?? F + 'baseline/', file = join(dir, zone + '.json');
  mkdirSync(dir, { recursive: true });
  const app = browser || pictures ? await start({ area, settingsDir, ...(publicDir && { publicDir }) }) : null;
  try {
    const T = loadThresholds(), loose = checkAgainst('HEAD');
    const checks = { B1: b1(c, base, ids, drop, T), B2: b2(c, base, ids, T), B3: await b3(app, c, zone, browser, T), B4: b4(c, base, ids, T), B5: b5(c, zone, ids, T) };
    checks.B6 = pictures ? await b6(app, c, base, zone, ids, dir, T, crossings) : { ok: null, state: '대기: --pictures로 시트를 만든 뒤 판정' };
    // 문턱을 이전 커밋보다 느슨하게 바꿨으면 실패다(통과 문턱을 낮춰 합격하는 길을 막는다).
    checks.thresholds = { ok: !loose.looser.length, hash: T.hash, comparedWith: loose.rev, found: loose.found, items: loose.looser.map(l => ({ ...l, cause: '문턱이 느슨해짐' })) };
    const result = { v: 1, zone, tiles: ids, baseline: BASE_TILES, thresholds: T.hash, ...(settingsDir && { settings: { dir: settingsDir, tilesWithSettings: Object.keys(JSON.parse(readFileSync(join(settingsDir, 'current.json'), 'utf8')).tiles).length } }), checks };
    writeFileSync(file, JSON.stringify(result, null, 1) + '\n');
    for (const [id, check] of Object.entries(checks)) console.log(zone, id, check.ok === true ? '합격' : check.ok === false ? '미달 ' + (check.items?.length ?? 0) + '건' : check.state ?? '대기', check.items?.slice(0, 3).map(i => `${i.layer ?? i.item ?? i.name ?? i.group + '/' + i.part}${i.want != null ? ' 기준 ' + i.want + ' 값 ' + i.value : ''} → ${i.cause}`).join(' · ') ?? '');
    return result;
  } finally { await app?.close(); }
}

/** 일부러 담장을 뺀 조각이 B1에서 떨어지고 원인이 '자료를 안 읽음'으로 나오는지 본다. */
export async function selftest() {
  const base = json(baselineFile), c = city('gwangju'), ids = BASE_TILES;
  const T = loadThresholds(), clean = b1(c, base, ids, [], T), dropped = b1(c, base, ids, ['street.fences'], T);
  const loose = looser(T, { ...T, b1: { ...T.b1, drawnMin: .5 } }).length === 1 && looser(T, T).length === 0;
  console.log('문턱 검사: 낮춘 값 잡음', loose);
  const hit = dropped.items.find(i => i.layer === 'street.fences');
  console.log('담장 그대로 B1', clean.ok ? '합격' : '미달 ' + clean.items.map(i => i.layer).join(','), '| 담장 뺀 B1', dropped.ok ? '합격' : '미달', hit ? `${hit.layer} 기준 ${hit.want} 값 ${hit.value} 원인 ${hit.cause}` : '담장 항목 없음');
  return loose && !dropped.ok && hit?.cause === '자료를 안 읽음';
}
