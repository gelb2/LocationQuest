// 명소 명단의 건물마다 클래스 하나를 골라 인스턴스를 적는다: F/landmarks/models/<건물키>.json. 모형을 새로 쓰지 않고 종류·이름·정면·색만 적으며 윤곽·높이·층수는 지도 자료가 준다.
//   node tools/factory/landmarks/instances.mjs --zone cheongnyangni [--check]   (--check는 하나하나 실제로 세워 본다)
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { dedupeRing } from '../../../src/mapped/building-settings.js';
import { faces } from '../../../src/world-real/jongno/facade-kit.js';
import { judge, namesOf } from './linking.mjs';
import { inZone } from './zone-items.mjs';

const o = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map(text => { const [key, ...rest] = text.trim().split(' '); return [key, rest.join(' ') || true]; })), here = new URL('.', import.meta.url).pathname;
const F = join(process.env.LQ_FACTORY_CACHE ?? process.env.FACTORY_CACHE ?? join(here, '../../../.terrain-cache'), 'seoul/factory'), 
  // 조각에서 건물이 없는 층은 작아서 압축하지 않은 파일로 있다.
  read = file => { const at = file.endsWith('.gz') && !existsSync(file) ? file.slice(0, -3) : file; return JSON.parse(at.endsWith('.gz') ? gunzipSync(readFileSync(at)) : readFileSync(at)); };

/** 이름으로 먼저 정하고, 이름이 말하지 않으면 용도와 크기로 정한다. [종류, 이름 규칙, 그 종류가 들어설 수 있는 용도] */
const byName = [
  ['office', /의원\s*회관|국회\s*의사당|(?:시|구|도)의회(?:청사|본관)?$/u],
  ['station', /역$/u, /운수|공장|철도/u], ['parking', /주차/u], ['fire', /소방|119/u], ['police', /경찰|파출소|지구대|치안센터/u], ['hospital', /병원|의료원|의원|보건소|요양|조리원|한의/u], ['hanok', /가옥|한옥|사당|재실|영휘원|향교|서원|사찰|[^병]원각/u],
  ['church', /교회|성당|예배/u], ['apartment', /^\d{2,4}동|^[A-Z가-하]동(?=$|[ (])|아파트|캐슬|자이|래미안|힐스|푸르지오|주상복합/u], ['hall', /테니스|온실|집하장|체육관|강당|실습장|공방|놀이터$/u], ['culture', /도서관|박물관|미술관|문화|극장|아트|예술|전시|갤러리|콘서트|기념관|시네마|공연/u], ['kids', /유치원|어린이|복지|경로|노인|청소년|유아|아동/u],
  ['university', /대학|캠퍼스|학관|강의|연구|본관|법학|공학|과학관|학부|대학원/u], ['school', /학교|초교|[가-힣]{2}(초|중|고)$/u], ['civic', /주민센터|동사무소|구청|청사|세무서|우체국|법원|등기소|공단|센터$|공공/u], ['retail', /마트|백화점|아울렛|시장|쇼핑|코스트코|몰$/u], ['hall', /체육|실내|수영|스포츠|창고|차고/u],
];
const byUse = [['school', /교육연구/u], ['hospital', /의료/u], ['kids', /노유자|수련/u], ['apartment', /공동주택/u], ['house', /단독주택/u], ['culture', /문화/u], ['retail', /판매/u], ['parking', /자동차/u], ['hall', /공장|창고|운동|위험물/u], ['station', /운수/u], ['church', /종교/u], ['office', /업무|방송|숙박/u], ['civic', /공공/u], ['shops', /근린|위락/u]];
export function typeOf(name, facts) {
  const use = facts.use?.use ?? '', floors = facts.floors?.use ?? 1, area = facts.id?.areaM2 ?? 0;
  for (const [type, rule, only] of byName) if (rule.test(name) && !(only && !only.test(use))) return type === 'civic' && floors > 9 ? 'office' : type === 'university' && area < 120 ? 'shops' : type;
  if (/교육연구/u.test(use) && !/학교|학원|초교/u.test(name)) return area < 120 ? 'shops' : 'university';
  const type = byUse.find(([, rule]) => rule.test(use))?.[0] ?? (floors > 9 ? 'office' : floors > 2 || area > 300 ? 'shops' : 'house');
  return type === 'office' && floors < 5 ? 'shops' : type;
}
/** 명소의 건물: 건물번호, 이름, 용도, 거리를 함께 본다. 번호 하나를 여러 명소가 나눠 쓰는 자료가 많아 번호만으로 정하지 않는다. 이미 다른 명소가 가진 건물은 뒤로 민다. */
const fits = { station: /운수|철도/u, school: /교육/u, university: /교육/u, hospital: /의료|교육|근린/u, culture: /문화|교육|관광|근린/u, retail: /판매/u, parking: /자동차/u, apartment: /공동/u, church: /종교/u, civic: /업무|공공|근린/u, fire: /업무|공공|근린/u, police: /업무|공공|근린/u, kids: /노유자|수련|교육/u, hall: /운동|교육|창고/u };
export const typeOfName = name => nameType(name);
const nameType = name => byName.find(([, rule]) => rule.test(name))?.[0], core = name => (name ?? '').replace(/\(.*?\)/gu, '').replace(/[\s·,]/gu, '').replace('태능', '태릉');
const alike = (a, b) => a.length > 1 && b.length > 1 && (a === b ? 70 : b.includes(a) ? 55 : a.length > 3 && b.length > 2 && a.includes(b) ? 40 : 0);
export function candidates(item, all, taken, seen = {}) {
  const type = nameType(item.name), want = fits[type], me = core(item.name), out = [], placed = Number.isFinite(item.lat);
  for (const x of all) {
    if (placed && Math.hypot((x.lon - item.lon) * 88400, (x.lat - item.lat) * 111000) > 300) continue;
    const link = judge(item, x, type, nameType); if (!link.ok) { if (link.host) item.host ??= { key: x.key, name: namesOf(x).own[0] ?? null, why: link.why }; continue; }
    const at = item.keys.indexOf(x.key), d = placed ? Math.hypot((x.lon - item.lon) * 88400, (x.lat - item.lat) * 111000) : 100, like = alike(me, core(x.building.name)); 
    const use = x.building.use ?? '', size = x.area * Math.max(1, Math.min(8, x.building.floors ?? 1)), exit = type === 'station' && /출입구/u.test(x.building.name ?? '');
    let score = like + (at < 0 ? 0 : 34 - at * 4) - Math.min(45, d / 3) + Math.min(16, Math.log2(size + 1)) + (want ? want.test(use) ? 20 : -12 : 0) + (like >= 55 && type !== 'station' ? Math.min(24, Math.max(0, Math.log2(size + 1) - 8) * 5) : 0) - (size < 25 && !exit ? 35 : 0) - ((x.building.heightM ?? 0) > 12 + (x.building.floors ?? 1) * 8 ? 40 : 0) - (taken.has(x.key) ? 48 : 0) - (seen[x.key] === '없음' ? 60 : 0);
    // 이름이 같은 건물이 여럿이면(학교의 교사와 창고) 번호보다 크기를 보고 본 건물을 고른다.
    if (link.why === '이름' || link.why === '종류가 같은 이름') score += Math.max(0, Math.min(8, Math.log2(size + 1) - 6)) * 10 - (at < 0 ? 0 : 24 - at * 4);
    if (type === 'station') score += exit ? 25 : want.test(use) && size > 200 ? 45 : like >= 55 && x.building.floors === 1 ? 20 : -40;
    out.push({ ...x, d: Math.round(d), score: Math.round(score), like, at, link });
  }
  return out.sort((a, b) => b.score - a.score);
}
const presets = new Map(read(join(here, '../../../src/world-real/factory/presets.json')).presets?.map(p => [p.id, p]) ?? read(join(here, '../../../src/world-real/factory/presets.json')).map(p => [p.id, p]));
// 사진을 보고 적은 생김새(looks.json, 건물키마다 하나). 벽은 skin으로, 나머지는 look으로 넘긴다.
const looks = existsSync(join(here, 'looks.json')) ? read(join(here, 'looks.json')) : {};
const lookOf = key => { const l = looks[key]; return l && { glass: l.glass, window: l.window, base: l.base, bands: l.bands, sign: l.sign }; };
const wallOf = (key, skin) => { const l = looks[key]; return l ? { ...skin, finish: l.finish ?? skin?.finish ?? 'stucco', wall: l.wall ?? skin?.wall ?? '#d3d0c6', trim: l.trim ?? skin?.trim, frame: l.frame ?? skin?.frame, window: l.window?.kind ?? skin?.window } : skin; };
// 실제 사진에서 본 외벽. 자동 설정보다 먼저다.
const seenWalls = read(join(here, 'seen.json'));
const bricks = new Map([['brick', { finish: 'brick', wall: '#9c5f48', trim: '#cbb79a', frame: '#e6e3da' }], ['plain', { finish: 'stucco', wall: '#d3d0c6', trim: '#b3b0a6', frame: '#5a6468' }]]);
const skinOf = (shape, name, school) => { if (seenWalls[name]) { const { from, ...skin } = seenWalls[name]; return skin; } const now = presetOf(shape), brick = now && /brick/u.test(now.finish); return school === 'brick' ? brick ? now : bricks.get('brick') : school === 'plain' && brick ? bricks.get('plain') : now; };
const presetOf = shape => { const p = presets.get(shape?.facade?.preset); return p && { finish: p.finish, wall: p.wall, trim: p.trim, frame: p.frame, window: p.window }; };
const shown = name => name.replace(/\s*\(.*\)\s*/u, '').replace(/^무명.*|^(기타 )?(청사|도서관|시설|공공청사|체육시설|연구시설|학교시설|주민센터|파출소|학교|문화시설|사회복지시설|공공청사시설|청소년수련시설)( 기타)?$/u, '').replace(/(운동장|어린이놀이터|재활용품집하장)$/u, '').replace(/^지방자치단체.*/u, '').slice(0, 16);

export function instances(zone) {
  const mine = inZone(zone), raw = read(join(F, 'landmarks/list.json')), list = (Array.isArray(raw) ? raw : raw.landmarks ?? raw.items ?? Object.values(raw)).filter(i => mine(i) && ['building', 'gate'].includes(i.kind)), index = read(join(F, 'run/tiles', zone, 'public/tiles/index.json')), book = new Map();
  for (const tile of Object.keys(index.tiles)) { const shape = read(join(F, 'shape', tile + '.json.gz')).buildings; for (const [key, facts] of Object.entries(read(join(F, 'facts', tile + '.json.gz')).buildings)) book.set(key, { key, tile, facts, shape: shape[key] }); }
  const guided = readdirSync(join(here, '../models/json')).filter(n => n.endsWith('.json')).map(n => read(join(here, '../models/json', n))), taken = new Set(guided.map(g => g.building)), named = new Set(guided.flatMap(g => g.landmarks ?? [g.landmark])), made = new Map(), lost = [], shared = [], links = [], schools = existsSync(join(F, 'landmarks/school-walls.json')) ? read(join(F, 'landmarks/school-walls.json')) : {}, eye = existsSync(join(F, 'landmarks/eye.json')) ? read(join(F, 'landmarks/eye.json')) : {}, roofs = existsSync(join(F, 'landmarks/roofs.json')) ? read(join(F, 'landmarks/roofs.json')) : {};
  const all = [], owner = new Set(taken);
  for (const tile of Object.keys(index.tiles)) { const [lon, lat] = index.tiles[tile].center, seen = new Set(); for (const b of read(join(F, 'run/tiles', zone, 'public/tiles', tile, `structures-${index.tiles[tile].layers.structures[0].slice(0, 12)}.json.gz`)).data.buildings) { const key = b.sourceId ?? b.id, known = book.get(key); if (!known || seen.has(key)) continue; seen.add(key); all.push({ ...known, building: b, lon: lon + b.point[0] / 88400, lat: lat - b.point[1] / 111000, area: Math.abs(b.ring.reduce((s, [x, z], i) => { const [p, q] = b.ring[(i + 1) % b.ring.length]; return s + x * q - p * z; }, 0)) / 2 }); } }
  // 이름까지 같은 건물이 있는 명소가 먼저 고른다.
  const sure = item => { const best = candidates(item, all, new Set())[0]; return best ? best.score + best.like + (best.at === 0 && best.d < 15 && item.keys.some(key => key.startsWith('way/')) ? 60 : 0) : -99; }, order = list.filter(item => !named.has(item.id)).map(item => [sure(item), item]).sort((a, b) => b[0] - a[0]).map(([, item]) => item);
  for (const item of order) {
    const found = candidates(item, all, owner, eye)[0];
    if (!found) { lost.push({ id: item.id, name: item.name, why: item.host?.why ?? '이름과 용도가 맞는 건물이 자리에 없다', host: item.host?.key }); continue; }
    links.push({ item, x: found });
    if (taken.has(found.key)) { lost.push({ id: item.id, name: item.name, why: '다른 명소의 수작업 모형에 이 명소 번호가 없다', host: found.key }); continue; }
    if (made.has(found.key)) { made.get(found.key).landmarks.push(item.id); shared.push([item.name, made.get(found.key).name, item.id]); continue; }
    owner.add(found.key); const { building } = found;
    const exit = nameType(item.name) === 'station' && (/출입구/u.test(building.name ?? '') || (building.floors ?? 1) === 1 && found.area < 130), type = exit ? 'exit' : nameType(item.name) === 'station' && found.score > 30 ? 'station' : typeOf(item.name, found.facts), edges = faces(building.ring), door = edges[found.shape?.entrance?.wall], front = door && door.length >= 4 ? door : edges.reduce((best, e) => e.length > best.length ? e : best);
    const facing = Math.round((Math.atan2(front.nx, -front.nz) * 180 / Math.PI + 360) % 360), under = nameType(item.name) === 'station' && !['station', 'exit'].includes(type);
    // 거의 같은 변이 여덟 개 넘게 둘러선 낮은 큰 방은 둥근 강당이다.
    const long = edges.filter(e => e.length > 3), around = long.reduce((n, e) => n + e.length, 0), round = (building.floors ?? 1) <= 3 && long.length >= 8 && 4 * Math.PI * found.area / around ** 2 > .9 && long.every(e => e.length < around * .2) && !building.holes?.length;
    const kind = round ? 'round' : type === 'apartment' && found.area > 2350 && (building.floors ?? 1) >= 24 || type === 'retail' && (building.floors ?? 1) >= 24 ? 'complex' : type;
    made.set(found.key, { landmarks: [item.id], tile: found.tile, kind, by: { d: found.d, score: found.score, name: building.name, use: building.use, why: found.link.why, off: found.link.off }, type, under, building, name: item.name, model: { v: 1, name: item.name, landmark: item.id, building: found.key, ops: [{ op: 'module', id: 'landmark', at: [0, 0, 0], turn: 0, args: { type: kind, roof: roofs[found.key], name: under ? '' : shown(item.name), facing, skin: wallOf(found.key, skinOf(found.shape, item.name, schools[found.key])), look: lookOf(found.key), ...(looks[found.key]?.floors ? { floors: looks[found.key].floors } : {}), seed: [...found.key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7) } }] } });
  }
  return { made, lost, shared, links, total: list.length };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const { made, lost, shared, total, links } = instances(o.zone), out = join(F, 'landmarks/models', o.zone), count = {}, bad = [], heavy = [];
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  const { partsModel } = o.check ? await import('../../../src/world-real/factory/index.js') : {};
  // 고른 연결을 다시 하나씩 견준다. 이름, 용도, 층수, 거리 가운데 하나라도 안 맞는 연결이 남으면 이 단계는 실패다.
  const wrong = links.map(({ item, x }) => ({ id: item.id, name: item.name, key: x.key, ...judge(item, x, nameType(item.name), nameType) })).filter(link => !link.ok);
  // 함께 쓰는 모형은 모형 파일에 두 번호가 모두 있어야 한다. 미연결은 별도로 기록하고 실패한다.
  writeFileSync(join(out, 'shared.txt'), shared.map(([, , id]) => id).join('\n'));
  writeFileSync(join(out, '../links-' + o.zone + '.json'), JSON.stringify({ v: 1, zone: o.zone, made: [...made].map(([key, { landmarks, name, type, building, by }]) => ({ key, landmarks, name, type, building: by.name ?? null, use: by.use ?? null, floors: building.floors, d: by.d, off: by.off, why: by.why })), lost, wrong }, null, 1));
  // 창이 아주 많은 큰 건물은 삼각형 한도를 넘는다: 같은 모형을 띠창으로, 그래도 넘으면 실패한다. 명소는 빼지 않는다.
  const lighter = [];
  const within = (model, context) => {
    const args = model.ops[0].args, tries = [{}, { look: { ...args.look, window: { kind: 'ribbon' } } }];
    for (const [index, change] of tries.entries()) {
      const held = { ...args }; Object.assign(args, change);
      try { const built = partsModel(model, context); if (index) lighter.push(`${model.name}: ${JSON.stringify(change)}`); return built; }
      catch (error) { if (index === tries.length - 1 || !/한도 \d+개를 넘는/.test(error.message)) throw error; for (const key of Object.keys(args)) delete args[key]; Object.assign(args, held); }
    }
  };
  for (const [key, { model, landmarks, type, building, name }] of made) {
    count[type] = (count[type] ?? 0) + 1;
    if (partsModel) try {
      const context = { outlines: [dedupeRing(building.ring)], holes: building.holes, heightM: building.heightM, floors: building.floors, year: building.year, use: building.use }, near = within(model, context); partsModel(model, { ...context, fine: false });
      for (const g of [near.wall, near.parts]) if (g && !g.attributes.position.array.every(Number.isFinite)) throw new Error('좌표가 숫자가 아니다');
      heavy.push([near.triangles, name, type]);
    } catch (error) { bad.push(`${name}(${type}): ${error.message}`); continue; }
    writeFileSync(join(out, key.replaceAll('/', '_') + '.json'), JSON.stringify({ ...model, landmarks }));
  }
  heavy.sort((a, b) => b[0] - a[0]);
  console.log(JSON.stringify({ 명소: total, 건물: made.size, 종류: count, 못세움: bad, 창을줄인모형: lighter, 못이음: lost, 안맞음: wrong, 함께쓰는건물: shared, 약한연결: [...made.values()].filter(x => x.by.score < 30).map(x => [x.name, x.by.name, x.by.use, x.by.d + 'm', x.by.score]), 지하역: [...made.values()].filter(x => x.under).map(x => x.name), 삼각형: { 합: heavy.reduce((n, x) => n + x[0], 0), 큰것: heavy.slice(0, 5) } }, null, 1));
  if (lost.length || wrong.length || bad.length) { console.error(`미연결 ${lost.length}곳, 안 맞는 명소 연결 ${wrong.length}곳, 서지 않는 모형 ${bad.length}개: ` + [...wrong.map(link => `${link.name}→${link.key}(${link.why})`), ...bad].slice(0, 20).join(', ')); process.exitCode = 1; }
}
