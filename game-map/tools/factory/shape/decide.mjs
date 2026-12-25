// decide(대조표 한 건, 문맥) → { settings, why }. 같은 입력이면 같은 설정이 나온다(설계서 5절).
import { hashId } from '../../../src/mapped/spatial.js';
import { DIRT_FACTOR, FAMILY_VARIANTS, NO_DATA_FALLBACK, WEAR_FACTOR, facadeCandidates, presetIndex } from './facade.mjs';
import { OSM_FINISH, amusementTier, isLightSteel, isWood, jitterColor, parseColor, structureText, subKind, useClass, venueOf, yearOf } from './classify.mjs';
import { nearWideRoad, groundDrop } from './ground.mjs';
import { decideProps, decideRoof } from './roof.mjs';
import { entranceSteps, entranceType, placeEntrance } from './entrance.mjs';
import { wallsOf } from './geometry.mjs';
import { MIN_HEIGHT_M, MAX_HEIGHT_M } from '../../../../src/shared/buildings/contract.mjs';
import { FACADE_PRESETS, checkSettings, normalizeSettings } from './shared.mjs';

const PRESET = (index) => FACADE_PRESETS[index];
export const LARGE_GROSS_M2 = 3000;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const STONE = new Set(['stone', 'stone-large', 'stone-rough']);

/** 규칙이 읽는 값을 대조표에서 한 번에 꺼낸다. */
export function readFacts(key, entry) {
  const parts = (entry.x?.ring ?? []).filter((ring) => ring.length >= 4);
  const useText = entry.use?.use ?? null;
  let cls = useClass(useText);
  const floors = Number.isInteger(entry.floors?.use) ? entry.floors.use : null;
  const year = yearOf(entry);
  const shops = (entry.shops?.first ?? 0) > 0;
  const structure = structureText(entry);
  const areaM2 = entry.id?.areaM2 ?? 0;
  // 이름이나 용도 글에 역·차고·주차장·숙박이 있으면 그것도 자료다(용도 칸이 비어 있어도 빈 건물로 세지 않는다).
  let sub = subKind(entry, cls, floors ?? 1, areaM2);
  const venue = cls === 'house' || cls === 'apartment' ? null : venueOf(entry);
  if (venue && !sub) sub = 'amusement';
  const blank = !cls && !structure.trim() && year === 0 && !sub;
  let inferred = false;
  if (!cls && !blank) {
    if (sub === 'parking' || sub === 'garage') cls = 'industrial';
    else if (sub === 'station' || sub === 'small') cls = 'transport';
    else if (sub === 'lodging') cls = 'commerce';
    else if (sub === 'amusement') cls = 'culture';
    else { cls = shops ? 'commerce' : (floors ?? 1) >= 10 ? 'office' : 'house'; inferred = true; if (cls === 'house') sub = null; }
  }
  const wood = isWood(entry);
  // 한옥으로 읽는 건물: 목구조 1층 이하(공동주택 아님)이고 지붕이 기와이거나 지붕 재료 자료가 없다. 지붕이 평슬래브·금속·슬레이트처럼 기와가 아니라고 적힌 것은 뺀다.
  const material = entry.roof?.material ?? null;
  // 이웃에서 옮겨 온 값(N)과 현재 규칙(k)의 모양은 이 건물의 자료가 아니라서 기와가 아니라는 근거로 쓰지 않는다.
  const notTile = ['flat', 'dome', 'skillion', 'mansard'].includes(entry.roof?.use) && ['o', 'r', 'v', 'u'].includes(entry.roof?.from);
  // 점포·창고·공장·사무소로 쓰는 1층 목조는 한옥 살림집이 아니라 목조 상가나 창고다(시장 골목의 431채가 한옥 벽으로 나왔다).
  const dwelling = !['apartment', 'commerce', 'industrial', 'office', 'transport'].includes(cls) && !shops;
  const hanokLike = wood && (floors ?? 1) <= 1 && dwelling && (material === 'tile' || (material === null && !notTile));
  const hanokAssumed = hanokLike && material === null;
  const koreanStyle = wood && /한식|한옥/.test(structure);
  if (sub === 'station' || sub === 'small') cls = 'transport';
  if (sub === 'parking' || sub === 'garage') cls = 'industrial';
  const gross = areaM2 * (floors ?? 1); // 연면적 어림: 건축면적 × 층수
  const large = gross >= LARGE_GROSS_M2 && (/판매/.test(entry.use?.use ?? '') || cls === 'transport');
  return {
    key, cls, sub, blank, inferred, floors: floors ?? 1, floorsKnown: floors !== null, year, parts, shops,
    wood, hanokLike, hanokAssumed, koreanStyle, light: isLightSteel(entry), block: /블[럭록]/.test(structure), tileRoof: entry.roof?.material === 'tile',
    areaM2, large, hanok: false, venue, tier: sub === 'amusement' ? amusementTier(areaM2, entry.height?.use) : null,
  };
}

/** 1~13번과 15번: 자료가 있는 건물의 외벽. blank인 건물은 null(14번이 정한다). */
export function primaryFacade(entry, c, seed) {
  const osmFinish = OSM_FINISH[String(entry.colours?.wallMaterial ?? '').toLowerCase()] ?? null;
  const osmColor = parseColor(entry.colours?.wall);
  if (c.blank && !osmFinish) return null;
  const effective = c.blank ? { ...c, cls: c.shops ? 'commerce' : 'house', inferred: true } : c;
  const { rule: tableRule, list, word } = facadeCandidates(entry, effective);
  const pick = (candidates) => candidates[hashId(`${seed}:facade`) % candidates.length];
  if (osmFinish || osmColor) {
    let pool = list;
    if (osmFinish) {
      pool = list.filter((i) => PRESET(i).finish === osmFinish);
      if (!pool.length) pool = FACADE_PRESETS.filter((p) => p.finish === osmFinish).map((p) => p.index);
    }
    const index = pick(pool);
    return { index, rule: '1', position: pool.indexOf(index), tableRule, osmColor, osmFinish, word };
  }
  const index = pick(list);
  return { index, rule: tableRule, position: list.indexOf(index), word };
}

/** 14번. near: 가까운 순의 이웃 {preset, floors}. */
export function fallbackFacade(c, family, seed) {
  if (family !== null) {
    const variants = FAMILY_VARIANTS[family];
    const index = variants[hashId(`${seed}:facade`) % variants.length];
    return { index, rule: '14a', position: variants.indexOf(index), family };
  }
  const list = c.shops ? NO_DATA_FALLBACK.shops : NO_DATA_FALLBACK.none;
  const index = list[hashId(`${seed}:facade`) % list.length];
  return { index, rule: '14b', position: list.indexOf(index) };
}

const GROUND_LISTS = {
  education: ['tile-beige', 'granite-white', 'granite-rough'],
  apartment: ['granite-white', 'granite-rough', 'stone-dark'],
  office: ['granite-white', 'granite-rough', 'stone-dark'],
};
const GROUND_ANY = ['granite-white', 'granite-rough', 'stone-dark', 'metal-dark', 'tile-beige'];

/**
 * 1층 마감의 후보. 1층의 외장 재료는 건축물대장에 없어 용도·구조·준공 연도로 고르며, 시기별 후보는 표현값이다.
 * 재료는 지도 셰이더가 읽는 다섯 가지(exterior.js groundPresets)뿐이다.
 */
export function groundCandidates({ cls, year, shops }, finish, structure = '') {
  const brick = /brick/.test(finish ?? '');
  if (shops) {
    if (/철골|강파이프|판넬|패널/.test(structure) && !/철근/.test(structure) && !(year > 0 && year < 1990)) return ['metal-dark', 'stone-dark', 'granite-white'];
    if (year >= 2010) return ['metal-dark', 'stone-dark', 'granite-white'];
    if (year >= 2000) return ['granite-white', 'stone-dark', 'granite-rough', 'metal-dark'];
    return brick ? ['granite-rough', 'tile-beige', 'granite-white'] : ['tile-beige', 'granite-rough', 'granite-white', 'stone-dark'];
  }
  if ((cls === 'house' || cls === 'apartment') && brick) return ['granite-rough', 'granite-white', 'tile-beige'];
  return GROUND_LISTS[cls] ?? GROUND_ANY;
}

const finishOf = (name) => FACADE_PRESETS.find((p) => p.name === name)?.finish;

/** 벽 몸통과 같은 마감을 뺀 후보. 건물 번호로 정한 자리부터 시작한다. */
export function groundOrder(c, finish, hash, structure = '') {
  const list = groundCandidates(c, finish, structure).filter((name) => finishOf(name) !== finish), from = hash('ground') % list.length;
  return [...list.slice(from), ...list.slice(0, from)];
}

/** 1층 마감: 벽 몸통과 다른 마감. 2층 이상일 때만. `chosen` 은 이웃과 견줘 고른 마감(tile.mjs groundChoices)이고, 벽 몸통과 같으면 다음 후보를 쓴다. */
export function groundFloor(c, body, hash, structure = '', chosen = undefined) {
  if (c.floors < 2 || c.hanok) return null;
  return chosen && finishOf(chosen) !== body.finish ? chosen : groundOrder(c, body.finish, hash, structure)[0];
}

function wearAndDirt(body, c, nearRoad) {
  const age = clamp((2026 - (c.year || 2026 - 25)) / 50, 0, 1);
  const aged = c.cls === 'apartment' && c.floors >= 10 ? age * 0.5 : age;
  const wear = clamp(aged * (WEAR_FACTOR[body.finish] ?? 1), 0.05, 1);
  const dirt = clamp(aged * (DIRT_FACTOR[c.cls ?? 'other'] ?? 1) + (nearRoad ? 0.1 : 0), 0.05, 1);
  return { wear, dirt };
}

const squash = (text) => String(text ?? '').replace(/[\s·\-_()（）]/g, '').toLowerCase();

/** 이 건물의 1층 상호들(같은 상호를 한 건물에 두 번 넣지 않으려고 건물 이름 간판과 견준다). */
export function shopNames(entry) {
  const names = [];
  for (const shop of entry.x?.groundShops ?? []) for (const n of [shop.name, shop.branch ? `${shop.name} ${shop.branch}` : null]) if (n) names.push(squash(n));
  return names;
}

function nameSign(entry, c, body, height, frontLength) {
  const name = entry.name?.use;
  if (!name || c.cls === 'house' || c.cls === 'apartment' || !c.parts.length) return { sign: null, skip: null };
  const chars = [...name];
  if (chars.length > 24 || /[\u0000-\u001f\u007f-\u009f]/.test(name)) return { sign: null, skip: 'name-long' };
  const key = squash(name);
  if (shopNames(entry).some((n) => n === key || (key.length >= 2 && (n.includes(key) || key.includes(n))))) return { sign: null, skip: 'shop-name' };
  const h = clamp(0.5 + height * 0.025, 0.8, 3);
  const w = clamp(chars.length * h * 0.62, 1.2, Math.max(1.2, Math.min(40, frontLength * 0.7)));
  const y = c.floors >= 6 ? Math.max(0, height - h - 1) : Math.min(Math.max(0, height - h), 3.2);
  const light = body.color && Number.parseInt(body.color.slice(1, 3), 16) > 150;
  return { sign: { text: name, face: 'front', along: 0.5, y: Number(y.toFixed(2)), size: [Number(w.toFixed(2)), Number(h.toFixed(2))], ink: light ? '#2a2d30' : '#f4f4f0', board: null, vertical: false }, skip: null };
}

const GLASS = new Set(['glass', 'glass-block']);

/** 1층 차양은 시장과 오래된 근생 일부에만 준다. 유리 업무빌딩과 새 건물에는 주지 않는다. */
export function awningRule(entry, c, finish, hash) {
  const names = [entry.name?.use, ...(entry.name?.seen ?? []).map((x) => x[1])].filter((v) => typeof v === 'string').join(' ');
  const market = c.cls === 'commerce' && c.floors <= 4 && (/시장|상가|마트/.test(names) || /판매/.test(entry.use?.use ?? ''));
  if (GLASS.has(finish)) return { on: false, rule: 'a0' };
  if (market) return { on: hash('awning') % 10 < 7, rule: 'a1' };
  const oldShop = c.cls === 'commerce' && c.shops && c.year > 0 && c.year < 1995 && c.floors <= 5 && !GLASS.has(finish);
  if (oldShop) return { on: hash('awning') % 10 < 3, rule: 'a2' };
  return { on: false, rule: 'a0' };
}

/**
 * 건물 하나의 설정. env: { key, landmarkKeys, ground, preset (정해 둔 외벽: primaryFacade 또는 fallbackFacade의 값) }
 */
export function decideBuilding(entry, env) {
  const { key } = env;
  const c = readFacts(key, entry);
  c.pavilion = env.pavilion ?? false;
  const hash = (item) => hashId(`${key}:${item}`);
  const facade = env.facade;
  const body = PRESET(facade.index);
  const why = { facade: `${facade.rule}/${facade.position}` };
  const flags = [];

  const roof = decideRoof(entry, c);
  c.hanok = roof.shape === 'hanok' || facade.index === presetIndex('hanok-plaster');
  if (c.hanokAssumed && c.hanok) flags.push('hanok-roof-assumed');
  why.roof = roof.rule;

  const settings = { v: 1, facts: {}, facade: {}, roof: {}, trims: {} };
  if (c.floorsKnown) settings.facts.floors = clamp(c.floors, 1, 130);
  const heightRaw = entry.height?.use;
  if (typeof heightRaw === 'number') {
    const h = clamp(heightRaw, MIN_HEIGHT_M, MAX_HEIGHT_M);
    if (h !== heightRaw && entry.height.from === 'v') {
      // 조각에 든 원본을 임의로 바꾸지 않는다. verify에서 원본과 설정의 충돌로 돌려보낸다.
      flags.push('vworld-height-out-of-range');
    } else {
      if (h !== heightRaw) flags.push('height-clamped');
      settings.facts.heightM = Number(h.toFixed(2));
    }
  }
  if (Array.isArray(entry.outline?.ring)) settings.facts.outline = entry.outline.ring;

  // 외벽
  const f = settings.facade;
  f.preset = body.name;
  if (facade.osmColor) f.color = facade.osmColor;
  f.tone = hash('tone') % 16;
  // 주택 계열과 14번은 같은 외벽 번호가 이웃에 줄지어 서지 않게 건물마다 색과 마모를 달리한다(한옥과 같은 단지는 그대로).
  const lowHome = c.cls === 'house' || (c.cls === 'apartment' && c.floors < 10);
  const varied = (lowHome || facade.rule.startsWith('14')) && !c.hanok && !facade.osmColor;
  if (varied) f.color = jitterColor(body.color, hashId(`${key}:hue`));
  const nearRoad = nearWideRoad(env.ground, c.parts);
  const { wear, dirt } = wearAndDirt({ finish: facade.osmFinish ?? body.finish }, c, nearRoad);
  // 벽 전체가 시커멓게 얼룩진 건물은 드물다: 낡음과 때는 0.7에서 멈춘다.
  f.wear = clamp(varied ? wear + ((hash('wear') % 3) - 1) / 15 : wear, 0.05, 0.7); f.dirt = Math.min(0.7, dirt);
  if (nearRoad === null) flags.push('road-unknown');
  const age = c.year >= 1998 ? 'stone' : 'concrete';
  const drop = groundDrop(env.ground, c.parts);
  if (drop === null) flags.push('ground-unknown');
  f.base = {
    finish: age === 'stone' ? 'stone-rough' : 'concrete',
    heightM: Number(clamp(0.45 + (hash('base') % 10) * 0.05 + (drop ?? 0), 0.2, 3).toFixed(2)),
    color: age === 'stone' ? '#8f897d' : '#979690',
  };
  const ground = groundFloor(c, { finish: facade.osmFinish ?? body.finish }, hash, structureText(entry), env.groundChoice);
  if (ground) { f.levels = [{ from: 1, to: 1, preset: ground }]; why.levels = ground; }

  // 입구
  const placed = placeEntrance(entry, env.mapRings ?? null);
  const kind = entranceType(entry, c, placed);
  const point = entry.entrance?.use?.point;
  if (Array.isArray(point)) {
    const type = kind.type;
    const door = { type, steps: entranceSteps(entry, env.ground, c.parts, type) };
    if (placed) { door.wall = placed.wall; door.at = placed.at; }
    if (type === 'canopy') door.canopy = true;
    settings.entrance = door;
    why.entrance = kind.rule + (placed ? (placed.distance > 3 ? '!far' : '') : '!no-wall');
    if (!placed) flags.push('entrance-wall-unanchored');
  } else {
    why.entrance = 'none';
  }

  // 창 간격: 업무·판매·근린은 앞벽 길이를 칸 수로 나눈 값에 가장 가까운 0.05
  const walls = wallsOf(c.parts);
  const front = placed ? placed.length : walls.length ? Math.max(...walls.map((w) => w.length)) : 0;
  if (front > 0 && (c.cls === 'office' || c.cls === 'commerce')) {
    const bays = Math.max(1, Math.round(front / 2.4));
    f.bay = Number(clamp(Math.round((front / bays / 2.4) / 0.05) * 0.05, 0.8, 1.4).toFixed(2));
    why.bay = `${bays}`;
  }

  // 지붕
  // 지붕 색: 항공 사진에서 잰 색이 먼저, 다음 OSM에 적힌 색, 없으면 구역의 평지붕 색 비율, 모두 없으면 재료 기본색.
  let roofColor = roof.color, roofColorRule = roof.colorRule;
  if (c.sub !== 'amusement' && env.roofColor && (env.roofColor.measured || (roof.colorRule !== 'osm' && roof.shape === 'flat'))) {
    roofColor = env.roofColor.rgb;
    roofColorRule = env.roofColor.measured ? 'aerial' : `aerial-share:${env.roofColor.subtype}`;
  }
  settings.roof = { shape: roof.shape, material: roof.material, color: roofColor };
  const props = decideProps(entry, c, roof.shape, hash);
  settings.roof.props = props.props;
  why.props = props.rule;
  why.roofColor = roofColorRule;

  // 부속
  const stoneBody = STONE.has(facade.osmFinish ?? body.finish);
  settings.trims.cornice = c.cls === 'religion' || (c.year > 0 && c.year < 1980 && stoneBody);
  settings.trims.balcony = c.cls === 'apartment' && c.floors >= 5 && c.year >= 1990;
  settings.trims.columns = settings.entrance?.type === 'pilotis' || c.tier === 'platform' ? clamp(Math.round(front / 4.5), 2, 24) : 0;
  if (c.sub === 'amusement') { settings.trims.unit = 0; settings.trims.pipe = 0; settings.trims.hood = 0; settings.trims.guard = 0; why.amusement = c.tier; }

  // 간판: 건물 이름은 주택이 아니고 이름이 있을 때 정면 위쪽에 한 개
  const { sign, skip } = nameSign(entry, c, f, settings.facts.heightM ?? c.floors * 3.2, front);
  if (sign) { settings.signs = [sign]; why.sign = 's1'; } else if (skip) why.sign = `s0:${skip}`;
  // 놀이시설 구역의 간판 띠: 구역 이름을 정면 위쪽에 한 줄(키오스크는 제외)
  const venueName = c.venue?.name;
  if (c.sub === 'amusement' && venueName && c.tier !== 'kiosk' && !settings.signs && [...venueName].length <= 24) {
    const h = 0.9, w = clamp([...venueName].length * 0.7, 2, Math.max(2, Math.min(40, front * 0.8)));
    settings.signs = [{ text: venueName, face: 'front', along: 0.5, y: Number(clamp((settings.facts.heightM ?? 5) - h - 0.3, 0, 560).toFixed(2)), size: [Number(w.toFixed(2)), h], ink: '#ffffff', board: settings.roof.color, vertical: false }];
    why.sign = 's2';
  }

  // 차양: 문 위 차양은 시장과 오래된 근생 일부에만. 그 밖에는 켜지 않고, 유리·고층 건물은 창 차양도 끈다.
  const awning = awningRule(entry, c, body.window === 'curtain' ? 'glass' : (facade.osmFinish ?? body.finish), hash);
  why.awning = awning.rule;
  if (settings.entrance) settings.entrance.canopy = settings.entrance.type === 'canopy' ? true : awning.on;
  if (GLASS.has(facade.osmFinish ?? body.finish) || body.window === 'curtain' || c.floors >= 6 || (c.year >= 2000)) settings.trims.hood = 0;

  if (env.landmarkKeys.has(key)) { settings.civic = 'none'; why.civic = 'landmark'; }
  if (flags.length) why.flags = flags;
  // 값을 못 찾은 항목: 대조표의 `find`와 항목별 `state`, 그리고 자료 없이 이웃으로 정한 외벽. 찾을 때까지 찾는 중으로 남고 값이 오면 다시 정한다.
  const find = new Set(entry.find?.items ?? []);
  for (const item of ['floors', 'height', 'use', 'structure', 'approved', 'roof', 'name', 'entrance']) if (entry[item]?.state === '찾는 중') find.add(item);
  if (entry.groundFloor?.state === '찾는 중') find.add('groundFloor');
  if (facade.rule.startsWith('14')) find.add('facade');
  // 지붕 재료 자료가 없어 한옥으로 가정한 건물: 항공 사진 등에서 지붕을 읽어 올 때까지 찾는 중이다(21.2).
  if (c.hanokAssumed && c.hanok) find.add('roof');
  if (find.size) { why.state = '찾는 중'; why.find = [...find].sort(); }

  const normalized = normalizeSettings(settings);
  const check = checkSettings(normalized);
  return { settings: normalized, why, check, cls: c.cls, floors: c.floors, ground: !!ground, wearDirt: [wear, dirt] };
}
