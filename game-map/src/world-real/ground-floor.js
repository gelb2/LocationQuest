import * as THREE from 'three';
import { drain } from './steps.js';
import { areaIndex } from '../mapped/area-index.js';
import { storeys } from '../mapped/facade-grid.js';
import { hashId } from '../mapped/spatial.js';
import { GeometryBatch, PaintedBatch, addBatch, ownership } from './geometry.js';
import { signAcross, signBoards as boards, signKind, signPaint, signScale, signSheet } from './letters.js';
import { interiorMaterial, roomKinds } from './shop-interior.js';
import { face, relief, wallFrame } from './street-buildings/exterior-geometry.js';

const signCell = { width: 176, height: 32, columns: 23, rows: 64 };
const business = /근린|판매|업무|의료|숙박|위락|문화|운동|자동차/;
const shutterColours = [['#aeb3b5', '#969b9d'], ['#7f929c', '#6e818b'], ['#73907a', '#647f6a'], ['#d0c9b6', '#bcb5a2']];

/** Every sign carries the registered name of a shop in that building. */
function* signMaterial(names, borrow) {
  let material;
  // The picture is as tall as the rows of names in it. The coordinates of each sign count from its top.
  const map = yield* signSheet(4096, signCell, [...names.keys()], (ctx, name, left) => {
    ctx.font = '700 23px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    ctx.fillText(name, left + signCell.width / 2, 17, signCell.width - 12);
  }, borrow && (() => (material = borrow('Shop signs')).map));
  const height = map.image.height / signScale;
  map.repeat.set(1, 2048 / height);
  map.offset.set(0, 1 - 2048 / height);
  return material ?? signPaint({ name: 'Shop signs', map, roughness: .62 });
}

function signUv(index, name) {
  const column = index % signCell.columns, row = Math.floor(index / signCell.columns), kind = signKind(name);
  const left = signAcross((column + .01) * signCell.width / 4096, kind), right = signAcross((column + .99) * signCell.width / 4096, kind);
  const top = 1 - (row + .05) * signCell.height / 2048, bottom = 1 - (row + .95) * signCell.height / 2048;
  return [[right, bottom], [left, bottom], [left, top], [right, top]];
}

const blade = { width: 40, height: 204, columns: 25, rows: 5 };

/** Signs that stick out of a wall carry the name one syllable below the other. */
function* bladeMaterial(names, borrow) {
  let material;
  // As tall as the rows of names in it, like the sign picture; the coordinates of each blade count from the top of a 1024 square.
  const map = yield* signSheet(1024, blade, names, (ctx, name, left) => {
    const step = Math.min(34, 190 / name.length);
    ctx.font = `700 ${Math.min(31, step)}px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
    [...name].forEach((letter, row) => ctx.fillText(letter, left + blade.width / 2, blade.height / 2 + (row - (name.length - 1) / 2) * step));
  }, borrow && (() => (material = borrow('Blade signs')).map));
  const height = map.image.height / signScale;
  map.repeat.set(1, 1024 / height);
  map.offset.set(0, 1 - 1024 / height);
  return material ?? signPaint({ name: 'Blade signs', map, roughness: .6 });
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

/** 재질이 조각보다 오래 남으므로 조각의 자료를 붙들지 않게 밖에 둔다. */
function roughTrim(shader) {
  shader.vertexShader = 'varying vec3 trimAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntrimAt = position;');
  shader.fragmentShader = 'varying vec3 trimAt;\nfloat trimNoise(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .86 + .22 * mix(trimNoise(trimAt * 9.), trimNoise(trimAt * 31.), .5);');
}

/** Kept apart from the assembly, so the parts it collected can be released. */
const shopLights = ({ sign, blade: board, glass }) => glow => {
  sign.emissiveIntensity = board.emissiveIntensity = glow * .55;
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
  const names = new Map();
  const signOf = name => {
    if (!names.has(name) && names.size < signCell.columns * signCell.rows) names.set(name, names.size);
    return names.get(name);
  };
  const trims = new PaintedBatch({ textured: false }), batches = { glass: new GeometryBatch(), sign: new GeometryBatch(), blade: new GeometryBatch(), frame: trims.in('#4d5254'), pier: trims.in('#918b80'), door: trims.in('#5b4a3f'), step: trims.in('#8f8c84'), housing: trims.in('#7b8082'), lightbox: trims.in('#e4e2db') };
  const slats = shutterColours.map(pair => pair.map(hex => trims.in(hex)));
  // A rolling shutter: its slats, the bar at its foot and the rails it runs in.
  const shutter = (wall, from, to, low, high, key) => {
    counts.shutters++;
    const [light, dark] = slats[key % slats.length];
    for (let y = high, strip = 0; y > low + .01; y -= .16, strip++) face(strip % 2 ? dark : light, wall, from, to, Math.max(low, y - .16), y, .1);
    relief(batches.frame, wall, from, to, low, low + .07, .09, .14);
    for (const side of [from - .05, to]) relief(batches.housing, wall, side, side + .05, low, high, .06, .13);
  };
  const rooms = [], blades = [], shown_name = new Set();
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
      for (const side of [-1, 1]) relief(batches.pier, wall, middle + side * (half + .45) - .12, middle + side * (half + .45) + .12, floor - .3, floor + 2.9, 1.6, 1.84);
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
      relief(batches.pier, wall, middle - width - .3, middle - width, floor - .2, floor + 2.5, 2.1, 2.5);
      relief(batches.pier, wall, middle + width, middle + width + .3, floor - .2, floor + 2.5, 2.1, 2.5);
      face(batches.door, wall, middle - width, middle + width, floor, floor + 2.1, 2.3);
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
      for (const [a, b] of [[0, Math.max(0, middle - 1.2)], [Math.min(wall.length, middle + 1.2), wall.length]]) if (b - a > .6) relief(batches.pier, wall, a, b, floor - .2, floor + 1.5, 2.1, 2.4);
    }
  };
  for (const item of buildings) {
    yield;
    ownership.id = item.id;
    if (replaced.has(item.id)) continue;
    const seed = hashId(item.id), roofY = item.baseY + item.heightM, shops = item.shops ?? [];
    current = item.id;
    let fronts = streetWalls(item, street, built).filter(({ wall }) => !faced(wall));
    // 설정이 있는 건물(서울)은 길이 8 m 안에 없거나 이웃 건물이 가려 길 쪽 벽을 못 찾아도 입구를 낸다: 설정의 입구 벽, 없으면 가장 긴 벽이 앞면이다.
    if (!fronts.length && item.settings?.entrance && item.heightM >= 2.6) {
      const walls = item.ring.slice(1).map((_, k) => wallFrame(item.ring[k], item.ring[k + 1])).filter(w => w.length >= 2.6), at = item.settings.entrance.wall;
      const named = Number.isInteger(at) && at + 1 < item.ring.length ? wallFrame(item.ring[at], item.ring[at + 1]) : undefined;
      const wall = named && named.length >= 2.6 ? named : walls.sort((a, b) => b.length - a.length)[0];
      if (wall && !faced(wall)) fronts = [{ wall, reach: 8, index: 0 }];
    }
    if (!fronts.length || item.heightM < 2.6) continue;
    counts.buildings++;
    // 한옥은 가게 앞이 아니라 대문과 담이 있는 집이다. 병원·사무실·학교·숙박 같은 건물의 1층은 셔터 내린 가게가 아니라 유리 로비다.
    const hanok = item.roof === 'hanok' || item.settings?.roof?.shape === 'hanok';
    const trading = isTrading(item) && !hanok;
    const lobby = trading && !shops.length && /의료|업무|숙박|문화|운동|교육|노유자|종교|공공/.test(item.use ?? '');
    const levelOf = wall => Math.max(...[.1, .5, .9].map(part => wall.at(wall.length * part, 0, .3)).map(([x, , z]) => ground(x, z)), item.baseY - 1.2);
    if (!trading) {
      // 설정의 입구 자리(entrance.wall: 윤곽의 변 번호 k는 지도 코드의 벽 k+1, at: 그 변 위의 0~1)가 있으면 그 자리에 낸다.
      const set = item.settings?.entrance, anchored = Number.isInteger(set?.wall) && set.wall + 1 < item.ring.length ? wallFrame(item.ring[set.wall], item.ring[set.wall + 1]) : undefined;
      const { wall } = anchored && anchored.length > 1.2 ? { wall: anchored } : fronts[0], floor = levelOf(wall);
      const type = item.settings?.entrance?.type ?? 'auto', pilotis = type === 'pilotis' || type === 'auto';
      const raised = pilotis && (type === 'pilotis' || ((item.floors ?? 1) >= 4 && (item.year ?? 0) >= 2002)) && wall.length > 6;
      const middle = Math.min(wall.length - 1.1, Math.max(1.1, wall.length * (anchored && Number.isFinite(set?.at) ? set.at : .25 + seed % 50 / 100)));
      if (type === 'none') {
        // 출입구를 두지 않기로 한 건물.
      } else if (!raised && type !== 'auto' && type !== 'steel' && type !== 'glass') {
        doorOfType(type, wall, middle, floor, seed, item);
      } else if (type === 'pilotis' && item.settings?.entrance) {
        // 필로티의 1층은 factory/pilotis.js가 짓는다(벽이 없다).
      } else if (raised) {
        // Newer villas stand on pillars with parking behind them.
        const from = 2.6, count = Math.max(1, Math.round((wall.length - from - .3) / 2.7)), width = (wall.length - from - .3) / count;
        face(batches.pier, wall, .05, wall.length - .05, floor - .4, floor + 2.85, .04);
        pane(wall, from, wall.length - .3, floor, floor + 2.5, floor, from, wall.length - .3 - from, seed, roomKinds.parking);
        for (let post = 0; post <= count; post++) relief(batches.pier, wall, from + post * width - .2, from + post * width + .2, floor - .3, floor + 2.6, 0, .22);
        entrance(wall, 1.25, floor, seed, true);
      } else if (floor + 2.7 < roofY + 1) entrance(wall, middle, floor, seed, type === 'steel' ? false : type === 'glass' ? true : (item.floors ?? 1) > 2);
      continue;
    }
    // Each shop upstairs, up to three a building, hangs a sign out of the corners of the main front, one above another.
    const [{ wall: main }] = fronts, upstairs = shops.filter(([storey, name]) => storey > 1 && name.length < 7 && !blades.includes(name)).slice(0, 3);
    for (const [order, named] of upstairs.entries()) {
      const low = item.baseY + storeys(item).height * 1.1 + (order >> 1) * 3.5, high = low + 3.2, along = order % 2 ? .3 : main.length - .35;
      if (blades.length >= blade.columns * blade.rows || item.heightM <= 8 || main.length <= 4 || high > item.baseY + item.heightM) break;
      const index = blades.push(named[1]) - 1;
      relief(trims.in('#3b4043'), main, along - .10, along + .10, low - .05, high + .05, .12, .86);
      const [u, v] = [signAcross(index % blade.columns * blade.width / 1024, signKind(named[1])), 1 - Math.floor(index / blade.columns) * blade.height / 1024], [w, h] = [blade.width / 1024, blade.height / 1024];
      for (const [side, from, to] of [[-.105, .83, .15], [.105, .15, .83]]) {
        const [a, b, c, d] = [main.at(along + side, low, from), main.at(along + side, low, to), main.at(along + side, high, to), main.at(along + side, high, from)];
        batches.blade.triangle(a, b, c, [[u, v - h], [u + w, v - h], [u + w, v]]);
        batches.blade.triangle(a, c, d, [[u, v - h], [u + w, v], [u, v]]);
      }
    }
    const street1 = shops.filter(([storey]) => storey === 1);
    let shown = 0;
    for (const [side, { wall, reach }] of fronts.slice(0, 3).entries()) {
      const floor = levelOf(wall), first = (item.floors ?? 1) > 1 && side === 0 && wall.length > 7 ? 2.3 : 0;
      if (floor + 3.1 > roofY + .4) continue;
      const span = wall.length - first, bays = Math.max(1, Math.round(span / 4.5)), width = span / bays;
      face(batches.pier, wall, .03, wall.length - .03, floor - .5, floor + 2.95, .045);
      if (first) entrance(wall, first / 2, floor, seed, true);
      for (let bay = 0; bay < bays; bay++) {
        const left = first + bay * width, key = seed + shown * 37, shop = street1[shown++];
        const from = left + .24, to = left + width - .24, door = key % 3, pitch = (to - from) / 3;
        // A shop in the register opens its bay under its own sign. A bay with no registered shop is shut two times in five.
        const shut = !shop && !lobby && key % 5 < 2;
        relief(batches.pier, wall, left - .02, left + .24, floor - .4, floor + 2.95, 0, .17);
        relief(batches.pier, wall, left + width - .24, left + width + .02, floor - .4, floor + 2.95, 0, .17);
        // The housing of the rolled-up shutter over every bay.
        relief(batches.housing, wall, from - .05, to + .05, floor + 2.6, floor + 2.8, 0, .21);
        if (shut) shutter(wall, from, to, floor - .02, floor + 2.6, key >>> 2);
        else {
          counts.openBays++;
          pane(wall, from, to, floor + .12, floor + 2.62, floor, from, to - from, key, roomKinds.shop);
          for (let mullion = 0; mullion <= 3; mullion++) relief(batches.frame, wall, from + mullion * pitch - .035, from + mullion * pitch + .035, floor, floor + 2.66, .06, .15);
          relief(batches.frame, wall, from, to, floor + 2.12, floor + 2.18, .06, .14);
          // Low panels beside the door, a threshold under it and its handle.
          for (let part = 0; part < 3; part++) if (part !== door) relief(batches.frame, wall, from + part * pitch, from + (part + 1) * pitch, floor - .3, floor + .42, .05, .13);
          relief(batches.step, wall, from + door * pitch - .1, from + (door + 1) * pitch + .1, floor - .3, floor + .10, 0, .42);
          relief(batches.frame, wall, from + (door + .8) * pitch, from + (door + .8) * pitch + .04, floor + .85, floor + 1.45, .15, .2);
          // Some shops keep their shutter half down over the top of the glass.
          if (shop && key % 7 === 0) shutter(wall, from, to, floor + 1.95, floor + 2.6, key >>> 2);
        }
        const board = (name, low) => {
          const sign = signOf(name);
          if (sign === undefined) return;
          counts.boards++;
          // Light boxes stand deeper off the wall in a pale case; painted boards sit close in a dark frame.
          const boxed = hashId(name) % 3 === 0, deep = boxed ? .36 : .24;
          relief(boxed ? batches.lightbox : batches.frame, wall, left + .10, left + width - .10, low, low + .8, 0, deep);
          face(batches.sign, wall, left + .14, left + width - .14, low + .04, low + .76, deep + .022, signUv(sign, name));
        };
        // 등록된 가게가 없는 정면의 첫 칸에는 건물 이름(주택이 아닌 건물, 쉼표 앞 첫 이름) 간판 하나를 단다. 첫 칸에 가게가 있으면 상가 자료에 빠진 가게를 다음 빈 칸에 단다.
        const named = bay ? missedShop(item) : item.name?.split(',')[0].trim() ?? missedShop(item);
        if (shop) board(shop[1], floor + 2.78);
        else if (named && named.length <= 14 && side === 0 && !shown_name.has(item.id) && shown_name.add(item.id)) board(named, floor + 2.78);
        else relief(batches.frame, wall, left + .10, left + width - .10, floor + 2.78, floor + 3.34, 0, .2);
        if (!shut && !lobby && (key >>> 5) % 5 < 2 && reach < 6) { counts.awnings++; awning(trims, wall, left + .2, left + width - .2, floor + 2.76, key >>> 3); }
        for (let storey = 2; storey <= 5; storey++) {
          const upstairs = side ? undefined : shops.filter(([level]) => level === storey)[bay];
          const low = item.baseY + (storey - .12) * storeys(item).height;
          if (upstairs && low + 1 < roofY) board(upstairs[1], low);
        }
      }
    }
  }
  // 빌린 간판 재질은 메시에 붙을 때까지 여기서 맡는다. 그 전에 조각이 떠나거나 오류가 나면 모두 돌려준다.
  const loans = new Map(), borrow = signs && (name => { const loan = signs.take(name); loans.set(name, loan); return loan.material; });
  const materials = {};
  try {
    materials.trim = new THREE.MeshStandardMaterial({ name: 'Shop trims', vertexColors: true, roughness: buildings.some(b => b.settings?.facade) ? .9 : .78, side: THREE.DoubleSide });
    materials.glass = interiorMaterial();
    materials.sign = yield* signMaterial(names, borrow);
    materials.blade = yield* bladeMaterial(blades, borrow);
    // 기둥·틀·턱이 매끈한 한 색으로 보이지 않게 거친 얼룩과 아래쪽 때를 얹는다.
    if (buildings.some(b => b.settings?.facade)) materials.trim.onBeforeCompile = roughTrim;
    for (const [name, batch] of [['blade', batches.blade], ['trim', trims], ['glass', batches.glass], ['sign', batches.sign]]) {
      const material = materials[name], mesh = addBatch(group, batch, material, { cast: name === 'trim' }), loan = loans.get(material.name);
      if (!mesh) { if (!loan) material.dispose(); continue; }
      // 조각이 떠날 때 돌려주도록 메시에 적어 둔다.
      if (loan) { mesh.userData.release = loan.release; loans.delete(material.name); }
      mesh.name = material.name;
      if (name === 'glass') mesh.geometry.setAttribute('room', new THREE.Float32BufferAttribute(rooms, 3));
    }
  } finally {
    for (const { release } of loans.values()) release();
  }
  const lights = shopLights(materials);
  lights.counts = { ...counts, withDoor: counts.withDoor.size };
  return lights;
}
