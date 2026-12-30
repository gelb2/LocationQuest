import * as THREE from 'three';
import { drain } from './steps.js';
import { areaIndex } from '../mapped/area-index.js';
import { storeys } from '../mapped/facade-grid.js';
import { hashId } from '../mapped/spatial.js';
import { GeometryBatch, PaintedBatch, addBatch, ownership } from './geometry.js';
import { signBoards as boards, signKind, signMost, signPaint, signPlan, signSheet } from './letters.js';
import { isPilotis } from './factory/pilotis.js';
import { interiorMaterial, roomKinds } from './shop-interior.js';
import { staged } from './stage-paint.js';
import { face, relief, wallFrame } from './street-buildings/exterior-geometry.js';
import { box, glows } from './detail-range/boxes.js';
import { signGlow } from './detail-range/look.js';
import { farColour } from './wall-far.js';

const business = /근린|판매|업무|의료|숙박|위락|문화|운동|자동차/;
const shutterColours = [['#aeb3b5', '#969b9d'], ['#7f929c', '#6e818b'], ['#73907a', '#647f6a'], ['#d0c9b6', '#bcb5a2']];

/** 먼 간판의 바탕색 상자. 번호는 signKind 와 같다. */
const signLooks = boards.map(([board]) => [box([1, 1, 1], [0, 0, 0], board, { rough: .62, glow: glows.sign })]);

/** 상호는 가로로, 돌출 간판은 한 글자씩 아래로 적는다. */
function letterBoard(ctx, { kind, left, top, width, height }, name) {
  if (kind === 'board') {
    ctx.font = '700 23px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    ctx.fillText(name, left + width / 2, top + 17, width - 12);
    return;
  }
  const step = Math.min(34, 190 / name.length);
  ctx.font = `700 ${Math.min(31, step)}px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
  [...name].forEach((letter, row) => ctx.fillText(letter, left + width / 2, top + height / 2 + (row - (name.length - 1) / 2) * step));
}
/** Every sign carries the registered name of a shop in that building. The boards on the walls and the blades that stick out of them share one picture. */
function* signMaterial(plan, nameOf, borrow) {
  let material;
  const map = yield* signSheet(plan, nameOf, (ctx, cell) => letterBoard(ctx, cell, nameOf(cell)), borrow && (() => (material = borrow('Shop signs')).map));
  return material ?? signPaint({ name: 'Shop signs', map, roughness: .62 });
}

/** 간판을 세우며 적어 두는 것. 그림의 자리는 이름이 다 모여야 정해지므로 그림 좌표를 마지막에 적는다(`paint`). 멀리서 그릴 바탕색 상자는 도형에 함께 싣는다(detail-range/boards.js). */
class SignLedger {
  names = { board: new Map(), blade: new Map() }; faces = []; rows = [];
  constructor(batch) { this.batch = batch; }
  /** 이름이 그림에서 갖는 번호. 자리가 다 찼으면 undefined 다. */
  index(kind, name) {
    const list = this.names[kind];
    if (!list.has(name) && list.size < signMost[kind + 's']) list.set(name, list.size);
    return list.get(name);
  }
  /** 다음에 더할 면이 그 이름의 간판이다. */
  face(kind, index, name) { this.faces.push({ kind, index, name, from: this.batch.positions.length / 3 }); }
  /** 방금 더한 `count` 꼭짓점이 간판 하나다. `at` 은 가운데, `[ax, az]` 는 폭의 방향, `size` 는 폭과 높이와 두께다. */
  stand(count, name, at, [ax, az], [wide, high, thick]) {
    this.rows.push(this.batch.positions.length / 3 - count, count, Math.max(wide, high), signKind(name), ax * wide, 0, az * wide, 0, 0, high, 0, 0, -az * thick, 0, ax * thick, 0, ...at, 1);
  }
  paint(plan) {
    const { array } = this.batch.uvs;
    for (const { kind, index, name, from } of this.faces) {
      // 벽의 간판은 face() 가, 돌출 간판의 양면은 아래의 조립이 더한 차례대로 두 삼각형의 여섯 꼭짓점에 적는다.
      const [left, right, low, high] = plan.corners(kind, index, name, kind === 'blade' ? [0, 0] : undefined);
      array.set(kind === 'board' ? [right, low, right, high, left, high, right, low, left, high, left, low] : [left, low, right, low, right, high, left, low, right, high, left, high], from * 2);
    }
  }
}

// 줄무늬 한 폭의 여섯 점: 벽 쪽 위, 앞 처마, 드리운 자락의 왼쪽과 오른쪽. `triangle` 은 값만 읽으므로 폭마다 다시 적는다.
const stripeCorners = Array.from({ length: 6 }, () => [0, 0, 0]);
/** Cloth in the two colours of a sign board. */
function awning(trims, wall, from, to, height, seed) {
  const cloth = boards[seed % boards.length].map(ink => trims.in(ink)), count = Math.max(2, Math.round((to - from) / .42)), [a, b, c, d, e, f] = stripeCorners;
  a[1] = b[1] = height; c[1] = d[1] = height - .42; e[1] = f[1] = height - .62;
  for (let stripe = 0; stripe < count; stripe++) {
    const left = from + (to - from) * stripe / count, right = from + (to - from) * (stripe + 1) / count, part = cloth[stripe % 2];
    a[0] = wall.x(left, .26); a[2] = wall.z(left, .26); b[0] = wall.x(right, .26); b[2] = wall.z(right, .26);
    c[0] = e[0] = wall.x(left, 1.12); c[2] = e[2] = wall.z(left, 1.12); d[0] = f[0] = wall.x(right, 1.12); d[2] = f[2] = wall.z(right, 1.12);
    part.triangle(a, c, b); part.triangle(b, c, d); part.triangle(c, e, d); part.triangle(d, e, f);
  }
}

/** Whether the register or the map gives the building a use with shops on its ground floor. */
export const isTrading = item => (item.shops?.length ?? 0) > 0 || business.test(item.use ?? '') || ['retail', 'commercial'].includes(item.role);

/** The walls that look onto a street: a short step out of them reaches a recorded street before another building. */
export function streetWalls(item, street, built) {
  const walls = [];
  for (let index = 1; index < item.ring.length; index++) {
    const wall = wallFrame(item.ring[index - 1], item.ring[index]);
    if (wall.length < 2.6) continue;
    for (const reach of [.8, 2, 3.5, 5.5, 8]) {
      const x = wall.x(wall.length / 2, reach), z = wall.z(wall.length / 2, reach);
      if (built(x, z)) break;
      if (!street(x, z)) continue;
      walls.push({ wall, reach, index });
      break;
    }
  }
  return walls.sort((a, b) => b.wall.length - a.wall.length);
}

/** 문 앞 땅의 높이차가 이보다 크면 문을 옮긴다. 문턱과 기둥은 바닥에서 0.3m까지 내려간다. */
const levelDoor = .3;
/** 벽의 `from`~`to` 앞에서 잰 땅의 가장 낮은 높이와 가장 높은 높이. */
function landAlong(ground, wall, from, to, out = .3) {
  let low = Infinity, high = -Infinity;
  const steps = Math.max(2, Math.ceil((to - from) / .6));
  for (let k = 0; k <= steps; k++) { const u = from + (to - from) * k / steps, y = ground(wall.x(u, out), wall.z(u, out)); low = Math.min(low, y); high = Math.max(high, y); }
  return [low, high];
}
/** 문이 땅을 딛고 설 자리. `walls` 의 앞에서부터, 벽마다 `middle(wall)` 에서 가까운 자리부터 본다. 문 앞이 0.3m 안으로 평평하고 문 위 끝(바닥에서 `high`)이 지붕 `roofY` 밑에 드는 첫 자리다. 없으면 undefined. */
export function doorSpot(walls, middle, ground, half, high, roofY) {
  for (const wall of walls) {
    const least = Math.min(half + .3, wall.length / 2), most = wall.length - least, first = Math.min(most, Math.max(least, middle(wall)));
    for (let away = 0; away <= most - least; away += .8) for (const u of away ? [first - away, first + away] : [first]) {
      if (u < least - 1e-6 || u > most + 1e-6) continue;
      const [low, floor] = landAlong(ground, wall, u - half, u + half);
      if (floor - low <= levelDoor && floor + high <= roofY + .3) return { wall, middle: u, floor };
    }
  }
}

/** 문 자리: 설정의 자리에서 가까운 곳, 길 쪽 벽, 이웃에 막히지 않은 나머지 벽 순서로 땅에 닿는 곳을 찾는다. 처마나 아치가 지붕에 걸리면 `plain` 으로 보통 문을 낸다. */
export function placeDoor(item, front, fronts, type, at, seed, { ground, built, faced }) {
  const roofY = item.baseY + item.heightM, middle = wall => wall.length * (wall === front && Number.isFinite(at) ? at : .25 + seed % 50 / 100);
  const others = () => item.ring.slice(1).map((end, k) => wallFrame(item.ring[k], end)).filter(wall => wall.length >= 2.6 && !faced(wall) && !built(wall.x(wall.length / 2, .8), wall.z(wall.length / 2, .8)));
  const [half, high] = { canopy: [1.5, 3.12], shutter: [1.8, 2.9], arch: [1.23, 3.65] }[type] ?? [1.23, 2.75];
  for (const walls of [() => [front], () => fronts.map(({ wall }) => wall), others]) {
    const list = walls(), spot = doorSpot(list, middle, ground, half, high, roofY);
    if (spot) return spot;
    const plain = high > 2.75 && doorSpot(list, middle, ground, 1.23, 2.75, roofY);
    if (plain) return { ...plain, plain };
  }
}

/** 문과 가게 정면을 낼 벽들. 설정이 있는 건물(서울)은 길이 8 m 안에 없거나 이웃 건물이 가려 길 쪽 벽을 못 찾아도 입구를 낸다: 설정의 입구 벽, 없으면 가장 긴 벽이 앞면이다. */
export function frontsOf(item, street, built, faced) {
  const fronts = streetWalls(item, street, built).filter(({ wall }) => !faced(wall));
  if (fronts.length || !item.settings?.entrance || item.heightM < 2.6) return fronts;
  const walls = item.ring.slice(1).map((end, k) => ({ wall: wallFrame(item.ring[k], end), reach: 8, index: k + 1 })).filter(({ wall }) => wall.length >= 2.6), at = item.settings.entrance.wall;
  const front = walls.find(({ index }) => index === at + 1) ?? walls.sort((a, b) => b.wall.length - a.wall.length)[0];
  return front && !faced(front.wall) ? [front] : [];
}

/** 가게가 아닌 건물의 문: { type, wall, index, middle, floor }. `index` 는 ring[index-1]→ring[index] 벽이다. 문을 내지 않으면 undefined다. 창틀(facade-props.js)도 이 자리를 비켜 간다. */
export function doorOf(item, fronts, seed, around) {
  // 설정의 입구 자리(entrance.wall: 윤곽의 변 번호 k는 지도 코드의 벽 k+1, at: 그 변 위의 0~1)가 있으면 그 자리에 낸다.
  const set = item.settings?.entrance, named = Number.isInteger(set?.wall) && set.wall + 1 < item.ring.length ? wallFrame(item.ring[set.wall], item.ring[set.wall + 1]) : undefined;
  const anchored = named?.length > 1.2 ? named : undefined, front = anchored ?? fronts[0].wall, type = set?.type ?? 'auto';
  // 출입구를 두지 않기로 한 건물과, 1층을 factory/pilotis.js가 짓는(벽이 없는) 필로티는 문을 내지 않는다.
  if (type === 'none' || item.pilotis || isPilotis(item)) return;
  const indexOf = wall => item.ring.findIndex(([x, z], k) => k && item.ring[k - 1][0] === wall.fromX && item.ring[k - 1][1] === wall.fromZ);
  if (type === 'auto' && (item.floors ?? 1) >= 4 && (item.year ?? 0) >= 2002 && front.length > 6) {
    const [low, floor] = landAlong(around.ground, front, 0, front.length);
    if (floor - low <= levelDoor) return { type, wall: front, index: indexOf(front), middle: 1.25, floor, raised: true };
  }
  const spot = placeDoor(item, front, fronts, type, anchored ? set.at : undefined, seed, around);
  return spot && { type, ...spot, index: indexOf(spot.wall) };
}

/** 가게 정면의 칸. 길 쪽 벽 셋까지 4.5m 안팎으로 나누고, 여러 층 건물의 앞면 첫 2.3m는 계단실 문이다. */
const shopBays = (item, wall, side) => {
  const first = (item.floors ?? 1) > 1 && side === 0 && wall.length > 7 ? 2.3 : 0, span = wall.length - first, bays = Math.max(1, Math.round(span / 4.5));
  return { first, bays, width: span / bays };
};
/** 칸이 딛는 땅 [가장 낮은 곳, 바닥]. 한 칸 안에서 땅이 0.9m 넘게 기울거나 지붕에 걸리면 벽으로 두고 undefined다. */
const bayLand = (item, wall, left, width, ground) => {
  const land = landAlong(ground, wall, left, left + width);
  return land[1] - land[0] > .9 || land[1] + 3.1 > item.baseY + item.heightM + .4 ? undefined : land;
};
/** 간판과 간판 자리의 띠가 가게 바닥에서 시작하는 높이와 간판의 키. */
const boardLow = 2.78, boardTall = .8;
/** 위층 가게 간판의 아래 높이. */
const upperBoard = (item, storey) => item.baseY + (storey - .12) * storeys(item).height;

/** 가게 간판이 벽을 차지한 네모 [벽 번호, 왼쪽, 오른쪽, 아래, 위]. 벽 물건(facade-props.js)이 이 자리를 비켜 간다. 이름이 없는 칸의 간판 띠와 모서리의 돌출 간판도 넣는다. */
export function signSpots(item, fronts, ground) {
  const spots = [];
  if (!fronts.length || item.heightM < 2.6 || item.roof === 'hanok' || item.settings?.roof?.shape === 'hanok' || !isTrading(item)) return spots;
  const roofY = item.baseY + item.heightM, shops = item.shops ?? [], [{ wall: main, index }] = fronts;
  const blades = item.heightM > 8 && main.length > 4 ? Math.min(3, shops.filter(([storey, name]) => storey > 1 && name.length < 7).length) : 0;
  for (let order = 0; order < blades; order++) {
    const low = item.baseY + storeys(item).height * 1.1 + (order >> 1) * 3.5, along = order % 2 ? .3 : main.length - .35;
    if (low + 3.2 <= roofY) spots.push([index, along - .11, along + .11, low - .05, low + 3.25]);
  }
  if (isPilotis(item)) return spots;
  for (const [side, front] of fronts.slice(0, 3).entries()) {
    const { first, bays, width } = shopBays(item, front.wall, side);
    for (let bay = 0; bay < bays; bay++) {
      const left = first + bay * width, land = bayLand(item, front.wall, left, width, ground);
      if (!land) continue;
      spots.push([front.index, left + .1, left + width - .1, land[1] + boardLow, land[1] + boardLow + boardTall]);
      for (let storey = 2; storey <= 5 && !side; storey++) {
        const low = upperBoard(item, storey);
        if (low + 1 < roofY && shops.filter(([level]) => level === storey)[bay]) spots.push([front.index, left + .1, left + width - .1, low, low + boardTall]);
      }
    }
  }
  return spots;
}

/** 재질이 조각보다 오래 남으므로 조각의 자료를 붙들지 않게 밖에 둔다. */
function roughTrim(shader) {
  shader.vertexShader = 'varying vec3 trimAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntrimAt = position;');
  shader.fragmentShader = 'varying vec3 trimAt;\nfloat trimNoise(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .86 + .22 * mix(trimNoise(trimAt * 9.), trimNoise(trimAt * 31.), .5);');
}

/** Kept apart from the assembly, so the parts it collected can be released. */
const shopLights = ({ sign, glass }) => glow => {
  if (sign) sign.emissiveIntensity = glow * signGlow;
  glass.userData.dusk.value = glow;
};

const plainName = name => name.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
const buildingName = /(빌딩|타워|상가|플라자|프라자|센터|회관|아파트|빌라|맨션|하우스|오피스텔|[0-9]층|역|별관|본관|bldg\.?|building|tower|plaza)$/i;
/** 상가 자료에 빠진 가게. 상가 자료가 있는 건물에서 건물 설정의 간판이 건물 이름도, 이미 있는 상호도 아닐 때 그 이름이다. */
export function missedShop(item) {
  const name = item.shops?.length ? item.settings?.signs?.[0]?.text.trim() : undefined, key = name && name.length <= 14 && !buildingName.test(name) && plainName(name);
  if (key && plainName(item.name ?? '') !== key && !item.shops.some(([, shop]) => plainName(shop).includes(key) || key.includes(plainName(shop)))) return name;
}

/** Shop fronts, doors, steps, awnings and signs at street level. The register gives the use and the shop names; the parts are drawn. */
export const assembleGroundFloors = (...args) => drain(groundFloorSteps(...args));

/** Shop fronts, one building a step. Returns the switch of their lights. */
export function* groundFloorSteps(group, data, ground, replaced, faced, signs) {
  const trims = new PaintedBatch({ textured: false }), batches = { glass: new GeometryBatch(), sign: new GeometryBatch(), frame: trims.in('#4d5254'), pier: trims.in('#918b80'), door: trims.in('#5b4a3f'), step: trims.in('#8f8c84'), housing: trims.in('#7b8082'), lightbox: trims.in('#e4e2db') };
  const slats = shutterColours.map(pair => pair.map(hex => trims.in(hex)));
  // A rolling shutter: its slats, the bar at its foot and the rails it runs in.
  const shutter = (wall, from, to, low, high, key) => {
    counts.shutters++;
    const [light, dark] = slats[key % slats.length];
    for (let y = high, strip = 0; y > low + .01; y -= .16, strip++) face(strip % 2 ? dark : light, wall, from, to, Math.max(low, y - .16), y, .1);
    relief(batches.frame, wall, from, to, low, low + .07, .09, .14);
    for (const side of [from - .05, to]) relief(batches.housing, wall, side, side + .05, low, high, .06, .13);
  };
  const rooms = [], ledger = new SignLedger(batches.sign), shown_name = new Set();
  // 세어 본 값(비교표용): 건물 수, 출입구가 있는 건물 수, 닫힌 셔터 칸, 열린 가게 칸, 차양, 간판.
  const counts = { buildings: 0, withDoor: new Set(), shutters: 0, openBays: 0, awnings: 0, boards: 0, fences: 0 };
  const buildings = data.structures.buildings, built = areaIndex(buildings);
  const street = areaIndex([...data.street.roadSurfaces, ...data.street.parkingLots, ...data.mobility.roads.filter(road => !road.recorded)]);

  const pane = (wall, from, to, low, high, floor, left, width, seed, kind) => {
    face(batches.glass, wall, from, to, low, high, .085, [[from - left, low - floor], [to - left, low - floor], [to - left, high - floor], [from - left, high - floor]]);
    for (let corner = 0; corner < 6; corner++) rooms.push(seed % 997, width, kind);
  };
  let current;
  const entrance = (wall, middle, floor, seed, glazed) => {
    counts.withDoor.add(current);
    const half = glazed ? .95 : .62;
    relief(batches.pier, wall, middle - half - .28, middle + half + .28, floor - .3, floor + 2.75, 0, .07);
    if (glazed) pane(wall, middle - half, middle + half, floor + .06, floor + 2.3, floor, middle - half, half * 2, seed, roomKinds.hall);
    else face(batches.door, wall, middle - half + .1, middle + half - .1, floor + .06, floor + 2.15, .09);
    relief(batches.frame, wall, middle - half, middle - half + .07, floor, floor + 2.36, .1, .2);
    relief(batches.frame, wall, middle + half - .07, middle + half, floor, floor + 2.36, .1, .2);
    if (glazed) relief(batches.frame, wall, middle - .035, middle + .035, floor, floor + 2.36, .1, .18);
    relief(batches.step, wall, middle - half - .3, middle + half + .3, floor + 2.5, floor + 2.62, 0, .95);
    relief(batches.step, wall, middle - half, middle + half, floor - .3, floor + .16, 0, .42);
    relief(batches.step, wall, middle - half, middle + half, floor - .3, floor + .07, .42, .74);
  };

  /** 담은 3m쯤마다 그 자리 땅에서 1.5m로 선다. 평평한 벽 앞에서는 한 장이다. */
  const fence = (wall, a, b) => {
    const [low, high] = landAlong(ground, wall, a, b, 2.25), count = high - low < .3 ? 1 : Math.ceil((b - a) / 3);
    for (let k = 0; k < count; k++) {
      const from = a + (b - a) * k / count, to = a + (b - a) * (k + 1) / count, [foot, top] = count > 1 ? landAlong(ground, wall, from, to, 2.25) : [low, high];
      relief(batches.pier, wall, from, to, foot - .2, top + 1.5, 2.1, 2.4);
    }
  };
  /** 벽에서 떨어져 서는 기둥의 밑. */
  const footOf = (wall, along, out, floor) => Math.min(floor, ground(wall.x(along, out), wall.z(along, out))) - .3;

  // 출입구 열 종류(설계 1.6의 entrance.type) 가운데 지도가 이미 가진 둘(glass, steel)과 필로티 밖의 일곱: shutter canopy arch gate open shops(= glass).
  const doorOfType = (type, wall, middle, floor, seed, item) => {
    const half = type === 'canopy' || type === 'shutter' ? 1.5 : .95;
    if (type === 'shutter') {
      const from = Math.max(.3, middle - half), to = Math.min(wall.length - .3, middle + half);
      relief(batches.housing, wall, from - .05, to + .05, floor + 2.6, floor + 2.85, 0, .21);
      shutter(wall, from, to, floor - .02, floor + 2.6, seed >>> 2);
      relief(batches.pier, wall, from - .3, from - .02, floor - .3, floor + 2.9, 0, .15);
      relief(batches.pier, wall, to + .02, to + .3, floor - .3, floor + 2.9, 0, .15);
    } else if (type === 'canopy') {
      entrance(wall, middle, floor, seed, true);
      // 두 기둥이 받친 큰 처마: 정문 위로 1.9 m 나온다.
      relief(batches.step, wall, middle - half - .6, middle + half + .6, floor + 2.9, floor + 3.12, 0, 1.9);
      for (const side of [-1, 1]) relief(batches.pier, wall, middle + side * (half + .45) - .12, middle + side * (half + .45) + .12, footOf(wall, middle + side * (half + .45), 1.72, floor), floor + 2.9, 1.6, 1.84);
    } else if (type === 'arch') {
      entrance(wall, middle, floor, seed, true);
      // 문 위를 반원으로 둥글게 만든 인방과 유리: 반원은 삼각 부채로 그린다.
      const rim = half + .28, centre = floor + 2.3, steps = 10;
      for (let k = 0; k < steps; k++) {
        const a0 = Math.PI * k / steps, a1 = Math.PI * (k + 1) / steps, at = (angle, scale, depth) => wall.at(middle + Math.cos(angle) * rim * scale, centre + Math.sin(angle) * rim * scale, depth);
        batches.glass.triangle(wall.at(middle, centre, .085), at(a0, .82, .085), at(a1, .82, .085), [[.5, 0], [.5, 0], [.5, 0]]);
        for (let corner = 0; corner < 3; corner++) rooms.push(seed % 997, half * 2, roomKinds.hall);
        for (const [x0, x1] of [[a0, a1]]) { batches.step.triangle(at(x0, .82, .08), at(x0, 1.06, .08), at(x1, 1.06, .08)); batches.step.triangle(at(x0, .82, .08), at(x1, 1.06, .08), at(x1, .82, .08)); }
      }
    } else if (type === 'gate') {
      // 대문: 담 사이의 철제 두 쪽 문과 그 위의 작은 기와 지붕. 담은 집 앞 2.2 m에 선다.
      const width = 1.7;
      relief(batches.pier, wall, middle - width - .3, middle - width, footOf(wall, middle - width, 2.3, floor), floor + 2.5, 2.1, 2.5);
      relief(batches.pier, wall, middle + width, middle + width + .3, footOf(wall, middle + width, 2.3, floor), floor + 2.5, 2.1, 2.5);
      face(batches.door, wall, middle - width, middle + width, footOf(wall, middle, 2.3, floor), floor + 2.1, 2.3);
      relief(batches.frame, wall, middle - .02, middle + .02, floor, floor + 2.1, 2.3, 2.34);
      relief(batches.step, wall, middle - width - .5, middle + width + .5, floor + 2.5, floor + 2.7, 1.9, 2.9);
      entrance(wall, middle, floor, seed, false);
    } else if (type === 'open') {
      // 문이 없는 통로: 어두운 안쪽 면과 양쪽 틀.
      relief(batches.pier, wall, middle - half - .28, middle - half, floor - .3, floor + 2.75, 0, .2);
      relief(batches.pier, wall, middle + half, middle + half + .28, floor - .3, floor + 2.75, 0, .2);
      relief(batches.pier, wall, middle - half - .28, middle + half + .28, floor + 2.5, floor + 2.75, 0, .2);
      face(batches.frame, wall, middle - half, middle + half, floor, floor + 2.5, -.5);
    } else entrance(wall, middle, floor, seed, true);
    // 단독·다가구 주택은 길과 집 사이에 담이 선다(대문이 있는 경우는 위에서 이미 그렸다).
    if (/단독|다가구/.test(item.use ?? '') && type !== 'gate' && wall.length > 5 && item.settings?.entrance?.fence !== false) {
      for (const [a, b] of [[0, Math.max(0, middle - 1.2)], [Math.min(wall.length, middle + 1.2), wall.length]]) if (b - a > .6) fence(wall, a, b);
    }
  };
  for (const item of buildings) {
    yield;
    ownership.id = item.id;
    if (replaced.has(item.id)) continue;
    const seed = hashId(item.id), roofY = item.baseY + item.heightM, shops = item.shops ?? [];
    current = item.id;
    const fronts = frontsOf(item, street, built, faced);
    if (!fronts.length || item.heightM < 2.6) continue;
    counts.buildings++;
    // 한옥은 가게 앞이 아니라 대문과 담이 있는 집이다. 병원·사무실·학교·숙박 같은 건물의 1층은 셔터 내린 가게가 아니라 유리 로비다.
    const hanok = item.roof === 'hanok' || item.settings?.roof?.shape === 'hanok';
    const trading = isTrading(item) && !hanok;
    const lobby = trading && !shops.length && /의료|업무|숙박|문화|운동|교육|노유자|종교|공공/.test(item.use ?? '');
    if (!trading) {
      const door = doorOf(item, fronts, seed, { ground, built, faced });
      if (!door) continue;
      const { type } = door;
      if (door.raised) {
        // Newer villas stand on pillars with parking behind them.
        const { wall, floor } = door, from = 2.6, count = Math.max(1, Math.round((wall.length - from - .3) / 2.7)), width = (wall.length - from - .3) / count;
        face(batches.pier, wall, .05, wall.length - .05, floor - .4, floor + 2.85, .04);
        pane(wall, from, wall.length - .3, floor, floor + 2.5, floor, from, wall.length - .3 - from, seed, roomKinds.parking);
        for (let post = 0; post <= count; post++) relief(batches.pier, wall, from + post * width - .2, from + post * width + .2, floor - .3, floor + 2.6, 0, .22);
        entrance(wall, 1.25, floor, seed, true);
        continue;
      }
      const { wall, middle, floor, plain } = door;
      if (!plain && type !== 'auto' && type !== 'steel' && type !== 'glass') doorOfType(type, wall, middle, floor, seed, item);
      else entrance(wall, middle, floor, seed, type === 'steel' ? false : type === 'auto' ? (item.floors ?? 1) > 2 : true);
      continue;
    }
    // Each shop upstairs, up to three a building, hangs a sign out of the corners of the main front, one above another.
    const [{ wall: main }] = fronts, upstairs = shops.filter(([storey, name]) => storey > 1 && name.length < 7 && !ledger.names.blade.has(name)).slice(0, 3);
    for (const [order, named] of upstairs.entries()) {
      const low = item.baseY + storeys(item).height * 1.1 + (order >> 1) * 3.5, high = low + 3.2, along = order % 2 ? .3 : main.length - .35;
      if (item.heightM <= 8 || main.length <= 4 || high > item.baseY + item.heightM) break;
      const index = ledger.index('blade', named[1]);
      if (index === undefined) break;
      relief(trims.in('#3b4043'), main, along - .10, along + .10, low - .05, high + .05, .12, .86);
      for (const [side, from, to] of [[-.105, .83, .15], [.105, .15, .83]]) {
        const [a, b, c, d] = [main.at(along + side, low, from), main.at(along + side, low, to), main.at(along + side, high, to), main.at(along + side, high, from)];
        ledger.face('blade', index, named[1]);
        batches.sign.triangle(a, b, c); batches.sign.triangle(a, c, d);
      }
      const near = main.at(along, 0, 0), out = main.at(along, 0, 1);
      ledger.stand(12, named[1], main.at(along, (low + high) / 2, .49), [out[0] - near[0], out[2] - near[2]], [.7, high - low, .23]);
    }
    const street1 = shops.filter(([storey]) => storey === 1);
    let shown = 0;
    // 필로티로 들어 올린 건물은 1층에 벽이 없어 가게 앞을 달 자리가 없다.
    if (isPilotis(item)) continue;
    for (const [side, { wall, reach }] of fronts.slice(0, 3).entries()) {
      const { first, bays, width } = shopBays(item, wall, side);
      const [stairFoot, stair] = first ? landAlong(ground, wall, .1, first) : [0, 0];
      if (first && stair - stairFoot <= levelDoor && stair + 2.75 <= roofY + .3) {
        face(batches.pier, wall, .03, first, stairFoot - .1, stair + 2.95, .045);
        entrance(wall, first / 2, stair, seed, true);
      }
      for (let bay = 0; bay < bays; bay++) {
        const left = first + bay * width, key = seed + shown * 37, shop = street1[shown++];
        const from = left + .24, to = left + width - .24, pitch = (to - from) / 3;
        // 칸마다 제 앞의 땅에 선다. 비탈에서는 칸이 계단처럼 어긋난다.
        const land = bayLand(item, wall, left, width, ground);
        if (!land) continue;
        const [foot, floor] = land;
        const rise = part => floor - landAlong(ground, wall, from + part * pitch, from + (part + 1) * pitch)[0], wanted = key % 3;
        const door = floor - foot <= levelDoor || rise(wanted) <= levelDoor ? wanted : [0, 1, 2].reduce((best, part) => rise(part) < rise(best) ? part : best);
        face(batches.pier, wall, Math.max(.03, left), Math.min(wall.length - .03, left + width), foot - .1, floor + 2.95, .045);
        // A shop in the register opens its bay under its own sign. A bay with no registered shop is shut two times in five.
        const shut = !shop && !lobby && key % 5 < 2;
        relief(batches.pier, wall, left - .02, left + .24, foot - .1, floor + 2.95, 0, .17);
        relief(batches.pier, wall, left + width - .24, left + width + .02, foot - .1, floor + 2.95, 0, .17);
        // The housing of the rolled-up shutter over every bay.
        relief(batches.housing, wall, from - .05, to + .05, floor + 2.6, floor + 2.8, 0, .21);
        if (shut) shutter(wall, from, to, floor - .02, floor + 2.6, key >>> 2);
        else {
          counts.openBays++;
          pane(wall, from, to, floor + .12, floor + 2.62, floor, from, to - from, key, roomKinds.shop);
          for (let mullion = 0; mullion <= 3; mullion++) relief(batches.frame, wall, from + mullion * pitch - .035, from + mullion * pitch + .035, floor, floor + 2.66, .06, .15);
          relief(batches.frame, wall, from, to, floor + 2.12, floor + 2.18, .06, .14);
          // Low panels beside the door, a threshold under it and its handle.
          for (let part = 0; part < 3; part++) if (part !== door) relief(batches.frame, wall, from + part * pitch, from + (part + 1) * pitch, foot - .1, floor + .42, .05, .13);
          relief(batches.step, wall, from + door * pitch - .1, from + (door + 1) * pitch + .1, foot - .1, floor + .10, 0, .42);
          relief(batches.frame, wall, from + (door + .8) * pitch, from + (door + .8) * pitch + .04, floor + .85, floor + 1.45, .15, .2);
          // Some shops keep their shutter half down over the top of the glass.
          if (shop && key % 7 === 0) shutter(wall, from, to, floor + 1.95, floor + 2.6, key >>> 2);
        }
        const board = (name, low) => {
          const sign = ledger.index('board', name);
          if (sign === undefined) return;
          counts.boards++;
          // Light boxes stand deeper off the wall in a pale case; painted boards sit close in a dark frame.
          const boxed = hashId(name) % 3 === 0, deep = boxed ? .36 : .24;
          relief(boxed ? batches.lightbox : batches.frame, wall, left + .10, left + width - .10, low, low + boardTall, 0, deep);
          ledger.face('board', sign, name);
          face(batches.sign, wall, left + .14, left + width - .14, low + .04, low + .76, deep + .022);
          const start = wall.at(0, 0, 0), end = wall.at(1, 0, 0);
          ledger.stand(6, name, wall.at(left + width / 2, low + .4, deep + .022), [end[0] - start[0], end[2] - start[2]], [width - .28, .72, .06]);
        };
        // 등록된 가게가 없는 정면의 첫 칸에는 건물 이름(주택이 아닌 건물, 쉼표 앞 첫 이름) 간판 하나를 단다. 첫 칸에 가게가 있으면 상가 자료에 빠진 가게를 다음 빈 칸에 단다.
        const named = bay ? missedShop(item) : item.name?.split(',')[0].trim() ?? missedShop(item);
        if (shop) board(shop[1], floor + boardLow);
        else if (named && named.length <= 14 && side === 0 && !shown_name.has(item.id) && shown_name.add(item.id)) board(named, floor + boardLow);
        else relief(batches.frame, wall, left + .10, left + width - .10, floor + boardLow, floor + 3.34, 0, .2);
        if (!shut && !lobby && (key >>> 5) % 5 < 2 && reach < 6) { counts.awnings++; awning(trims, wall, left + .2, left + width - .2, floor + 2.76, key >>> 3); }
        for (let storey = 2; storey <= 5; storey++) {
          const upstairs = side ? undefined : shops.filter(([level]) => level === storey)[bay];
          const low = upperBoard(item, storey);
          if (upstairs && low + 1 < roofY) board(upstairs[1], low);
        }
      }
    }
  }
  // 빌린 간판 재질은 메시에 붙을 때까지 여기서 맡는다. 그 전에 조각이 떠나거나 오류가 나면 모두 돌려준다.
  const loans = new Map(), borrow = signs && (name => { const loan = signs.take(name); loans.set(name, loan); return loan.material; });
  const materials = {};
  try {
    const rough = buildings.some(b => b.settings?.facade);
    materials.trim = new THREE.MeshStandardMaterial({ name: 'Shop trims', vertexColors: true, roughness: rough ? .9 : .78, side: THREE.DoubleSide });
    materials.glass = interiorMaterial();
    if (ledger.rows.length) {
      const { board, blade } = ledger.names, given = { board: [...board.keys()], blade: [...blade.keys()] }, plan = signPlan(board.size, blade.size);
      ledger.paint(plan);
      materials.sign = yield* signMaterial(plan, ({ kind, index }) => given[kind][index], borrow);
    }
    // 기둥·틀·턱이 매끈한 한 색으로 보이지 않게 거친 얼룩과 아래쪽 때를 얹는다.
    if (rough) materials.trim.onBeforeCompile = roughTrim;
    staged(materials.trim, 'trim', farColour(rough ? .97 : 1));
    for (const [name, batch] of [['trim', trims], ['glass', batches.glass], ['sign', batches.sign]]) {
      const material = materials[name];
      if (!material) continue;
      const mesh = addBatch(group, batch, material, { cast: name === 'trim' }), loan = loans.get(material.name);
      if (!mesh) { if (!loan) { material.map?.dispose(); material.dispose(); } continue; }
      // 조각이 떠날 때 돌려주도록 메시에 적어 둔다.
      if (loan) { mesh.userData.release = loan.release; loans.delete(material.name); }
      mesh.name = material.name;
      if (name === 'glass') mesh.geometry.setAttribute('room', new THREE.Float32BufferAttribute(rooms, 3));
      if (name === 'sign') mesh.geometry.userData.boards = { rows: Float32Array.from(ledger.rows), looks: signLooks };
    }
  } finally {
    for (const { release } of loans.values()) release();
  }
  const lights = shopLights(materials);
  lights.counts = { ...counts, withDoor: counts.withDoor.size };
  return lights;
}
