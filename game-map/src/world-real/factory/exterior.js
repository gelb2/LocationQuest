// 서울 건물 제작기 · 외벽 결정(설계 5.1·5.2·5.3·7.3). 지도의 작업자(worker)도 부르므로 DOM과 텍스처를 쓰지 않는다.
import { buildingStyle, districtPalette, hashId } from '../../mapped/spatial.js';
import { storeys } from '../../mapped/facade-grid.js';
import { gable, tiledRoof } from '../../mapped/roof-forms.js';
import presets from './presets.json' with { type: 'json' };
import windows from './windows.json' with { type: 'json' };
import finishes from './finishes.json' with { type: 'json' };

export { presets, windows, finishes };

const useCoef = use => /공장|창고|자동차|위험물/.test(use) ? 1.2 : /근린|판매|숙박|위락|방송/.test(use) ? 1.0 : /주택/.test(use) ? .9 : /교육/.test(use) ? .7 : /업무/.test(use) ? .6 : /문화|공공|종교|운동|운수|의료|노유자/.test(use) ? .5 : .9;
const finishById = Object.fromEntries(finishes.map(k => [k.id, k]));

/**
 * 설계 7.3의 식. 나이 = clamp((2026 - 준공) / 50, 0, 1)(준공이 없으면 0.5), 공동주택 10층 이상은 다시 칠하므로 나이 x 0.5.
 * wear = clamp(나이 x 마감 계수, .05, 1), dirt = clamp(나이 x 용도 계수 + 길 계수, .05, 1). 길 계수는 폭 12 m 이상 길에서 10 m 안이면 .1.
 */
export function wearOf({ year, use = '', kind = 'stucco', floors = 1, wideRoad = false }, now = 2026) {
  let age = year > 1800 ? Math.min(1, Math.max(0, (now - year) / 50)) : .5;
  if (/공동주택/.test(use) && floors >= 10) age *= .5;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  return { wear: clamp(age * (finishById[kind]?.wearFactor ?? 1), .05, 1), dirt: clamp(age * useCoef(use) + (wideRoad ? .1 : 0), .05, 1) };
}

const presetByName = Object.fromEntries(presets.map(p => [p.id, p]));
const pickBy = (list, key) => list[hashId(key) % list.length];
const names = list => list.map(n => presetByName[n] ?? presets[n]);

/** 5.2의 규칙 3~14: 용도·구조·층수·연도로 외벽 목록의 번호를 고른다(규칙 1~2의 OSM·대장 글은 shape 단계가 먼저 처리한다). */
export function presetIndex(item) {
  const F = item.floors ?? Math.max(1, Math.round((item.heightM ?? 3.2) / 3.2)), Y = item.year ?? 0, use = item.use ?? '', structure = item.structure ?? '', key = item.id;
  const sets = [];
  if (item.roof === 'hanok') return 48;   // 한옥은 용도와 상관없이 회벽 + 나무 기둥·인방 + 살창
  if (/공동주택/.test(use) && F >= 10) sets.push(Y >= 1 && Y < 1990 ? [46] : Y >= 2005 ? [47] : [9, 10, 11]);
  else if (/공동주택/.test(use)) sets.push(Y && Y < 1990 ? [0, 2, 27, 20] : Y < 2002 && Y ? [0, 2, 14, 15, 26] : Y < 2013 && Y ? [14, 24, 29, 4] : Y ? [12, 13, 31, 24] : [0, 2, 14, 15, 26]);
  else if (/단독주택/.test(use)) {
    if (/목/.test(structure) && item.roof === 'hanok') sets.push([48]);
    else if (/블[럭록]/.test(structure)) sets.push([17, 18]);
    else sets.push(!Y || Y < 1982 ? [6, 17, 0] : Y < 2000 ? [0, 2, 15, 16] : Y < 2013 ? [4, 14, 29] : [12, 13, 19, 38]);
  } else if (/철골|판넬|강파이프/.test(structure) && !/철근/.test(structure) && F <= 2) sets.push([34, 35, 8]);
  else if (/공장|창고|자동차|위험물/.test(use)) sets.push([8, 34, 35]);
  else if (/교육/.test(use)) sets.push(F >= 6 ? [22, 44] : [45, 0, 22]);
  else if (/종교/.test(use)) sets.push([0, 22, 21, 16]);
  else if (/문화|운동|운수/.test(use)) sets.push([22, 32, 36, 42]);
  else if (/의료|노유자/.test(use)) sets.push([22, 32, 43, 29]);
  else if (/업무/.test(use) && F >= 10) sets.push(Y && Y < 1990 ? [43, 44, 23] : Y && Y < 2000 ? [22, 23, 25, 40] : [39, 40, 41, 42]);
  else if (/근린|판매|숙박|업무|위락|방송/.test(use)) sets.push(Y && Y < 1990 ? [1, 26, 27, 20] : Y && Y < 2000 ? [1, 3, 26, 44] : Y && Y < 2010 ? [22, 3, 32, 43] : Y ? [5, 25, 33, 36, 37, 12] : [1, 26]);
  else sets.push((item.shops?.length ?? 0) > 0 ? [1, 26] : [6, 17]);
  return pickBy(sets[0], key + 'facade');
}

// 쌍창 프리셋은 서울 건물의 73%다. 폭과 단 수가 다른 네 가지로 나눈다(표현값). 쌍창이 열에 넷, 나머지가 둘씩이다.
const pairs = ['pair', 'pair', 'pair-wide', 'pair-step', 'pair-low'];
/** 프리셋이 고른 쌍창의 변형. 10층부터는 단지의 동끼리 창이 같으므로 나누지 않는다. */
const windowOf = (item, kind) => kind === 'pair' && item.settings && (item.floors ?? 1) < 10 ? pairs[hashId(item.id + 'window') % pairs.length] : kind;

/** 창 칸을 맞출 앞벽의 길이. 제작기가 창 간격을 정한 건물은 그 식(2.4 m로 나눈 칸 수)에 넣어 `set`이 나오는 가장 긴 벽이고, 나머지는 가장 긴 벽이다. */
function frontOf(ring, set) {
  let longest = 0, front = 0;
  for (let i = 1; i < (ring?.length ?? 0); i++) {
    const length = Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]);
    longest = Math.max(longest, length);
    if (set !== undefined && Math.abs(Math.min(1.4, Math.max(.8, length / Math.max(1, Math.round(length / 2.4)) / 2.4)) - set) < .026) front = Math.max(front, length);
  }
  return front || longest;
}

/**
 * 창 간격 배율(1이면 12 m에 다섯 칸, 2.4 m). 창 종류의 간격(windows.json의 geometry.bay)에서, 앞벽이 칸 수로 나누어떨어지는 데 필요한 만큼만 움직인다. 앞벽이 한 칸보다 짧으면 종류의 간격 그대로다.
 * 제작기의 값은 창 종류와 상관없이 2.4 m로 나눈 것이라 앞벽을 찾는 데만 쓴다. 그대로 쓰면 3 m 간격의 창도 촘촘해진다.
 * 벽 전체를 유리로 잇는 창은 간격이 없어 제작기의 값이나 1에 둔다. 한옥은 창이 2 m 간격의 기둥 사이에 선다. 셰이더가 읽는 0.05 단위로 낸다.
 */
export function bayOf(item, ex = exteriorOf(item)) {
  const step = value => Math.round(Math.min(2, Math.max(.5, value)) * 20) / 20;
  const set = item.settings?.facade?.bay;
  if (ex.finish === 'hanok') return step(set ?? .853);
  const { geometry, trim } = windows.find(({ id }) => id === ex.window) ?? windows[1];
  if (!trim?.[0]) return step(set ?? 1);
  const front = frontOf(item.ring, set), own = geometry.bay;
  return step((front < own ? own : front / Math.round(front / own)) / 2.4);
}

/**
 * 건물 한 채의 외벽: { preset, finish, window, wall, trim, frame, roof, base, levels, wear, dirt, tone }.
 * item.settings.facade가 있으면 그 값(설계 1.6)을, 없으면 지금 buildingStyle(0~11)과 5.2의 규칙을 쓴다. 광주는 settings가 없어 지금과 같은 종류가 나온다.
 */
export function exteriorOf(item, { now = 2026 } = {}) {
  const set = item.settings?.facade ?? {};
  const base = set.preset ? presetByName[set.preset] : item.settings ? undefined : undefined;
  const style = buildingStyle(item), legacy = item.source !== 'gis_buildings' || !item.use || /^gis_buildings\/(?!11)/.test(item.id ?? '');
  const preset = base ?? (legacy ? { ...presets[style], index: style } : presets[presetIndex(item)]);
  const F = item.floors ?? 1, Y = item.year ?? 0, use = item.use ?? '';
  const finish = set.finish ?? preset.finish, w = wearOf({ year: Y, use, kind: finish, floors: F, wideRoad: !!item.wideRoad }, now);
  const baseOf = set.base === null ? null : set.base ?? { finish: (Y && Y < 1998) ? 'concrete' : 'stone-rough', heightM: Math.min(.9, Math.max(.45, .45 + (item.slopeM ?? 0))), color: (Y && Y < 1998) ? '#9d9c97' : '#8f897d' };
  return {
    preset: preset.id, index: preset.index, finish, window: set.window ?? windowOf(item, preset.window),
    wall: set.color ?? preset.wall, trim: set.trim ?? preset.trim, frame: set.frame ?? preset.frame,
    roof: { ...roofShape(item), ...(item.settings?.roof ?? {}) }, base: baseOf, levels: set.levels ?? [],
    // 한옥 회벽은 오래돼도 검게 얼룩지지 않는다: 때를 0.4에서 자른다.
    wear: set.wear ?? w.wear, dirt: finish === 'hanok' ? Math.min(.4, set.dirt ?? w.dirt) : set.dirt ?? w.dirt, tone: set.tone ?? hashId(item.id + 'tone') % 16,
  };
}

/** 5.3의 지붕 모양. 오목한 윤곽이라 hip으로 덮지 못하면 flat으로 내리고 이유를 남긴다. */
export function roofShape(item) {
  const raw = item.roof ?? 'flat';
  if (raw === 'hanok') return { shape: 'hanok', material: 'tile', color: '#3b3b3e', parapetM: 0 };
  if (raw !== 'pitched') return { shape: 'flat', material: 'concrete', color: (item.year && item.year < 2000) ? '#6d8f78' : '#8b8e88', parapetM: .9 };
  // 경사 지붕: 지도 자료는 맞배·모임을 가르지 않으므로(서울 대장은 맞배가 대부분) 기본은 맞배다. 모임(roofKind === 'hipped')만 hip을 쓰고,
  // 오목한 윤곽이라 hip으로 덮지 못하면 긴 변을 따라 용마루를 낸 맞배로 내린다. 평지붕으로 내리지 않는다.
  if (item.roofKind === 'hipped' && tiledRoof({ ring: item.ring, holes: item.holes ?? [], roof: 'pitched' })) return { shape: 'hip', material: 'tile', color: '#4a545c', parapetM: 0 };
  return { shape: 'gable', material: 'tile', color: '#7b4b3a', parapetM: 0, ...(item.roofKind === 'hipped' ? { reason: '오목한 윤곽이라 hip으로 덮지 못해 맞배로 그림' } : {}) };
}


/** 1층만 다른 돌로 두르는 외벽. 제작기가 고르는 다섯 가지이고, 셰이더가 이 차례로 마감과 색을 읽는다. */
export const groundPresets = ['granite-rough', 'granite-white', 'stone-dark', 'metal-dark', 'tile-beige'].map(name => ({ layer: finishById[presetByName[name].finish].layer, wall: presetByName[name].wall }));
const groundNumbers = { 'granite-rough': 1, 'granite-white': 2, 'stone-dark': 3, 'metal-dark': 4, 'tile-beige': 5 };
/** 1층 마감의 번호. 0은 위층과 같다. 1층짜리와, 1층에 벽이 없는 필로티 건물은 0이다. */
function groundOf(item, ex) {
  const level = ex.levels.find(({ from, to }) => from === 1 && to === 1);
  return !level || item.pilotis || storeys(item).count < 2 ? 0 : groundNumbers[level.preset] ?? 0;
}

const hexBytes = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const legacyFinish = { brick: 'brick', tile: 'tile', stone: 'stone', panel: 'panel', glass: 'glass', stucco: 'stucco', tower: 'tower' };

/** 꼭짓점이 싣는 값(설계 6.2): skin의 둘째 바이트는 창 번호(0~15) + 1층 마감 x16 + 발코니 x128이다. 어느 재질(창 종류)의 배치에 넣는지와 skin·tint·trim 네 바이트씩. 설정이 없는 건물은 undefined(지금 12종 재질). */
export function skinOf(item) {
  if (!item.settings?.facade) return undefined;
  const ex = exteriorOf(item), layer = finishes.find(f => f.id === ex.finish)?.layer ?? 0;
  const window = Math.max(0, windows.findIndex(w => w.id === ex.window)), bay = Math.round(bayOf(item, ex) * 20);
  const byte = v => Math.round(Math.min(1, Math.max(0, v)) * 255);
  const apartment = /공동주택/.test(item.use ?? '') && (item.floors ?? 1) >= 4 ? 1 : 0;
  return { window, skin: [layer, window + 16 * groundOf(item, ex) + 128 * (item.settings.trims?.balcony === true && apartment), bay, apartment], tint: [...hexBytes(ex.wall), byte(ex.wear)], trim: [...hexBytes(ex.frame), byte(ex.dirt)], exterior: ex };
}

/** 이 건물의 외벽을 그리는 재질의 번호와 마감 값. 마감 배열이 있는 지도에서 설정이 있으면 창 종류 자리(12번부터), 나머지는 팔레트 12종이다. 서 있는 벽과 잔해 벽이 함께 쓴다. */
export function wallOf(item, facades) {
  const skin = facades.length > districtPalette.length ? skinOf(item) : undefined;
  return { skin, style: skin ? districtPalette.length + skin.window : buildingStyle(item) };
}

/** 외벽과 지붕 색을 지금 팔레트의 모양(facade, roof, trim, pattern, frame)으로: 처마·갓돌·창 부속이 같은 색을 읽게 한다. */
export function paletteOf(item) {
  if (!item.settings?.facade) return districtPalette[buildingStyle(item)];
  const ex = exteriorOf(item), pattern = ex.finish === 'glass' || ex.window === 'curtain' || ex.window === 'ribbon' && /glass|panel|metal/.test(ex.finish) ? 'glass' : legacyFinish[ex.finish] ?? (/brick/.test(ex.finish) ? 'brick' : /stone|mosaic|tile/.test(ex.finish) ? 'tile' : /stucco/.test(ex.finish) ? 'stucco' : /metal|louver/.test(ex.finish) ? 'panel' : 'tile');
  return { facade: ex.wall, roof: ex.roof.color, trim: ex.trim, frame: ex.frame, pattern, accent: ex.trim };
}

/** 2D 지도가 읽는 0~11번 모양: 설정이 있으면 벽 색이 가장 가까운 팔레트를 쓴다. */
export function styleOf(item) {
  if (!item.settings?.facade) return buildingStyle(item);
  const ex = exteriorOf(item), color = hex => hexBytes(hex);
  let best = 0, bestD = Infinity;
  districtPalette.forEach((p, i) => { const a = color(p.facade), b = color(ex.wall), d = a.reduce((s, v, k) => s + (v - b[k]) ** 2, 0) + (p.pattern === (legacyFinish[ex.finish] ?? '') ? 0 : 3000); if (d < bestD) { bestD = d; best = i; } });
  return best;
}

/** 설계 5.3의 입구 종류 규칙(자료가 없을 때). */
export function entranceType(item) {
  const F = item.floors ?? 1, Y = item.year ?? 0, use = item.use ?? '';
  if ((item.shops?.length ?? 0) > 0) return 'shops';
  if (/공장|창고|자동차|위험물/.test(use)) return 'shutter';
  if (/공동주택|다가구/.test(use) && F >= 4 && Y >= 2002) return 'pilotis';
  if (/공동주택|다가구/.test(use) && F >= 3) return 'glass';   // 공동 현관
  if (item.roof === 'hanok') return 'gate';
  if (/업무|공공|교육|문화/.test(use) && F >= 6) return 'canopy';
  if (/주택/.test(use)) return 'steel';
  return 'glass';
}

/**
 * 모양 결정 단계(shape)가 낼 설정의 일부를 같은 규칙으로 만든다: 외벽 이름, 입구 종류, 지붕. 시험 장면과 지도 연결 점검용이다.
 * 같은 입력이면 같은 설정이 나온다.
 */
export function settingsOf(item) {
  const preset = presets[presetIndex(item)], shape = item.roof === 'hanok' ? 'hanok' : item.roof === 'pitched' ? (hashId(item.id + 'roof') % 2 ? 'gable' : 'hip') : 'flat';
  const roof = roofShape({ ...item, roof: item.roof });
  return { facade: { preset: preset.id }, entrance: { type: entranceType(item) }, roof: { shape: roof.shape === 'flat' && shape !== 'flat' ? shape : roof.shape, material: roof.material, color: roof.color, parapetM: roof.parapetM } };
}
