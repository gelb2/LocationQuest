// 정본: [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) · [자료값과 표현값](../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import * as THREE from 'three';
import { facadeGrid, storeys } from '../mapped/facade-grid.js';
import { hashId, hashMore, hashNumber, isTower } from '../mapped/spatial.js';
import { glassAbove, shutWindows } from './factory/base-course.js';
import { bayOf, paletteOf, skinOf } from './factory/exterior.js';
import { FRAME, kindById } from './factory/window-geometry.js';
import { areaIndex } from '../mapped/area-index.js';
import { detailLayer } from './detail-range.js';
import { doorOf, frontsOf, isTrading, signSpots } from './ground-floor.js';
import { wallFrame } from './street-buildings/exterior-geometry.js';
import { touch } from './picture-size.js';
import counted from './facade-capacity.json' with { type: 'json' };
import { keepThin, orderThin } from './thin-parts.js';

// What hangs on a wall, each kind one instanced mesh for the whole map, drawn within its reach of a close camera.
// Window surrounds and guards are a few centimetres deep and go first; condensers and hoods cast shadows and stay longest.
// A band of glass across a whole storey gets a sill and a head over the wall's length and mullions on its painted frames.
export const propKinds = { frame: 70, rim: 70, fin: 70, guard: 45, rail: 90, hood: 120, band: 120, unit: 150, pipe: 150 };
const casting = new Set(['hood', 'unit']);
// 터치 기기는 빈 자리를 그리지 않고 찬 개수만 보낸다.
// Each placed prop: where it stands, the angle of the wall's outward direction, its width and height scale, and its tint's number.
export const propStride = 7;
/** 창틀 메쉬 모델의 가로 전체 폭(m)과 세로 비율은 window-geometry.js의 FRAME과 같다. 아래 shapes.frame이 그 값을 쓴다. */
const stride = propStride;
const tints = [], tintNumbers = new Map();
export function tintOf(colour) {
  const key = colour.getHex();
  if (!tintNumbers.has(key)) { tintNumbers.set(key, tints.length); tints.push(colour.clone()); }
  return tintNumbers.get(key);
}

/** Triangles for a box in a prop's own metres: x along the wall, y up, z out of it. `skip` names faces nobody sees. */
function box(out, [x0, x1], [y0, y1], [z0, z1], shade, skip = '') {
  const faces = {
    front: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
    top: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
    bottom: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
    left: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
    right: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
  };
  const whole = extent([[x0, y0, z0], [x1, y1, z1]]);
  for (const [name, quad] of Object.entries(faces)) if (!skip.includes(name)) quadInto(out, quad, shade * (name === 'bottom' ? .7 : 1), whole);
}

/** 가운데와 축마다 가운데에서 끝까지의 길이. 한 화소보다 가늘어질 때 이 덩어리째 넓힌다(thin-parts.js). */
function extent(corners) {
  const low = [0, 1, 2].map(axis => Math.min(...corners.map(corner => corner[axis]))), high = [0, 1, 2].map(axis => Math.max(...corners.map(corner => corner[axis])));
  return { core: low.map((value, axis) => (value + high[axis]) / 2), reach: low.map((value, axis) => (high[axis] - value) / 2) };
}

function quadInto(out, [a, b, c, d], shade, { core, reach } = extent([a, b, c, d])) {
  for (const corner of [a, b, c, a, c, d]) { out.position.push(...corner); out.color.push(shade, shade, shade); out.core.push(...core); out.reach.push(...reach); }
}

function geometryOf(make) {
  const out = { position: [], color: [], core: [], reach: [] };
  make(out);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(out.color, 3));
  geometry.setAttribute('thinCore', new THREE.Float32BufferAttribute(out.core, 3));
  geometry.setAttribute('thinReach', new THREE.Float32BufferAttribute(out.reach, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Shapes in metres, except that window parts span y 0 to 1 and are stretched to the painted frame's height.
export const shapes = {
  // The stone sill, the lintel and both jambs on the painted frame, and the mullion between the two panes.
  frame: () => geometryOf(out => {
    box(out, [-FRAME.outer, -FRAME.inner], [0, 1], [0, .045], .92, 'bottom');
    box(out, [FRAME.inner, FRAME.outer], [0, 1], [0, .045], .92, 'bottom');
    box(out, [-FRAME.outer, FRAME.outer], [FRAME.top, 1.02], [0, .11], .96);
    box(out, [-.95, .95], [-.05, .008], [0, .15], 1.04);
    box(out, [-.028, .028], [0, FRAME.top], [0, .028], .5, 'top bottom');
  }),
  // 돌 테두리가 없는 벽의 금속 틀: 유리 가장자리에 붙은 네 변과 가운데 문설주.
  rim: () => geometryOf(out => {
    for (const side of [-1, 1]) box(out, side < 0 ? [-FRAME.inner - .05, -FRAME.inner + .012] : [FRAME.inner - .012, FRAME.inner + .05], [0, FRAME.top], [0, .035], .95, 'top bottom');
    box(out, [-FRAME.inner - .05, FRAME.inner + .05], [FRAME.top - .008, FRAME.top + .03], [0, .035], .95, 'left right');
    box(out, [-FRAME.inner - .05, FRAME.inner + .05], [-.03, .012], [0, .05], 1, 'left right bottom');
    box(out, [-.022, .022], [0, FRAME.top], [0, .025], .85, 'top bottom');
  }),
  // Bars over the glass, standing off the wall.
  guard: () => geometryOf(out => {
    for (let bar = 0; bar < 5; bar++) { const x = -.6 + bar * .3; box(out, [x - .012, x + .012], [.02, .98], [.07, .092], 1, 'top bottom'); }
    for (const y of [.02, .5, .96]) box(out, [-.78, .78], [y, y + .025], [.066, .095], 1, 'left right');
    for (const x of [-.78, .78]) box(out, [x - .015, x + .015], [.02, .98], [0, .07], .8, 'top bottom front');
  }),
  // A flower rail across the foot of a window.
  rail: () => geometryOf(out => {
    box(out, [-.92, .92], [-.09, -.05], [0, .3], .9);
    box(out, [-.92, .92], [.58, .62], [.26, .3], 1);
    for (const x of [-.9, .9]) box(out, [x - .02, x + .02], [.58, .62], [0, .3], 1, 'front');
    for (let bar = 0; bar < 13; bar++) { const x = -.9 + bar * .15; box(out, [x - .009, x + .009], [-.05, .58], [.27, .288], 1, 'top bottom'); }
  }),
  // A sloping awning over a window and the two brackets that carry it.
  hood: () => geometryOf(out => {
    const [l, r] = [-.98, .98], lip = .03;
    quadInto(out, [[l, -.16, .55], [r, -.16, .55], [r, 0, 0], [l, 0, 0]], 1);
    quadInto(out, [[l, -.16 - lip, .55], [l, -lip, 0], [r, -lip, 0], [r, -.16 - lip, .55]], .62);
    quadInto(out, [[l, -.16 - lip, .55], [r, -.16 - lip, .55], [r, -.16, .55], [l, -.16, .55]], .85);
    for (const x of [l + .05, r - .05]) {
      quadInto(out, [[x, -.36, 0], [x, -.16 - lip, .5], [x, -lip, 0], [x, -lip, 0]], .55);
      quadInto(out, [[x, -.36, 0], [x, -lip, 0], [x, -lip, 0], [x, -.16 - lip, .5]], .55);
    }
  }),
  // The outdoor half of an air conditioner on an angle-iron bracket.
  unit: () => geometryOf(out => {
    box(out, [-.4, .4], [0, .56], [.06, .34], .95);
    const sides = 8, disc = extent([[-.29, .09, .343], [.09, .47, .343]]);
    for (let side = 0; side < sides; side++) {
      const [a, b] = [side, side + 1].map(step => step / sides * Math.PI * 2);
      const at = turn => [-.1 + Math.cos(turn) * .19, .28 + Math.sin(turn) * .19, .343];
      quadInto(out, [[-.1, .28, .343], at(a), at(b), at(b)], .22, disc);
    }
    box(out, [.17, .36], [.06, .5], [.34, .343], .7, 'top bottom left right');
    for (const x of [-.33, .33]) {
      box(out, [x - .02, x + .02], [-.04, 0], [0, .38], .38, 'top');
      quadInto(out, [[x + .015, -.34, 0], [x + .015, -.04, .3], [x + .015, -.01, .3], [x + .015, -.3, 0]], .38);
      quadInto(out, [[x - .015, -.34, 0], [x - .015, -.3, 0], [x - .015, -.01, .3], [x - .015, -.04, .3]], .38);
    }
  }),
  // A downpipe from the parapet to the ground.
  pipe: () => geometryOf(out => box(out, [-.05, .05], [0, 1], [.04, .14], 1, 'top bottom')),
  // The sill and the head of a ribbon of glass, stretched to the length of the wall.
  band: () => geometryOf(out => {
    box(out, [-.5, .5], [-.07, 0], [0, .13], 1.02);
    box(out, [-.5, .5], [1, 1.035], [0, .07], .9);
  }),
  // The aluminium mullions on both edges and the middle of a frame painted on the ribbon.
  fin: () => geometryOf(out => {
    for (const x of [-.844, 0, .844]) box(out, [x - .026, x + .026], [0, 1], [0, .06], .8, 'top bottom');
  }),
};

const hoodColours = ['#5f8f9a', '#9a9c98', '#7a5a44', '#d8cfb8', '#4f7a5c'].map(hex => new THREE.Color(hex));
const guardColours = ['#e6e6e0', '#b8bcbc', '#3f5a4c', '#2b2d2e'].map(hex => new THREE.Color(hex));
const railColours = ['#2b2d2e', '#e2e2dc', '#5b4a3c', '#43494c'].map(hex => new THREE.Color(hex));
const pipeColours = ['#8d9192', '#c9bfa8', '#4f5253', '#d9d6cc'].map(hex => new THREE.Color(hex));
const unitColours = ['#e3e4df', '#d6d7d1', '#ece8dc', '#c9cbc6'].map(hex => new THREE.Color(hex));
const residential = /주택/;

/** The streets a wall can look onto, for `facadePropSteps`. */
export const streetIndex = data => areaIndex([...data.street.roadSurfaces, ...data.street.parkingLots, ...data.mobility.roads.filter(road => !road.recorded)]);

// 건물 하나의 물건을 세는 동안 쓰는 자리. 생성 함수는 건물 사이에서만 쉬므로 조각 여럿이 번갈아 돌아도 섞이지 않는다.
const noFronts = [], shopWalls = new Set(), doors = new Map(), boards = new Set(), boardKey = (index, level) => index * 1000 + level;
const paintedRect = { x: 4, y: 6, width: 18, height: 22 }, tintScratch = new THREE.Color();
/** 가게 간판의 네모(signSpots) 가운데 벽 `index` 의 `[left, right]` x `[low, high]` 에 걸리는 것이 있는지. */
const onSign = (signs, index, left, right, low, high) => signs.some(sign => sign[0] === index && left < sign[2] && right > sign[1] && low < sign[4] && high > sign[3]);
/** 실외기와 받침대가 놓인 자리에서 차지하는 반폭, 아래, 위(m). shapes.unit의 크기다. */
const unitHalf = .4, unitDown = .34, unitUp = .56;
const unitFits = (signs, index, wall, along, y) => along > .45 && along + .45 < wall.length && !onSign(signs, index, along - unitHalf, along + unitHalf, y - unitDown, y + unitUp);
const level = (item, height, block, px) => item.baseY + (block + 3 * (1 - px / facadeGrid.size)) * height;

/** 물건 목록을 모으는 자리. 조각마다 다시 만들지 않고, 다 모은 만큼만 새 배열로 낸다. */
class List {
  values = new Float32Array(1024);
  length = 0;
  push7(a, b, c, d, e, f, g) {
    let { values, length } = this;
    if (length + propStride > values.length) { values = new Float32Array(values.length * 2); values.set(this.values); this.values = values; }
    values[length] = a; values[length + 1] = b; values[length + 2] = c; values[length + 3] = d; values[length + 4] = e; values[length + 5] = f; values[length + 6] = g;
    this.length = length + propStride;
  }
}
const spareLists = [];
const emptyLists = () => spareLists.pop() ?? Object.fromEntries(Object.keys(propKinds).map(kind => [kind, new List()]));

/** The painted windows of a building's walls, as the wall texture lays them: a 12 m tile of five columns and three storeys.
 * Returns the props that hang on them, placed by use, age and height. `built` finds the building under a point, `street` a street. */
export function* facadePropSteps(buildings, replaced, faced, { ground, built, street }) {
  const lists = emptyLists();
  for (const kind in lists) lists[kind].length = 0;
  const metre = facadeGrid.width / facadeGrid.size;
  const put = (kind, wall, along, y, width, height, colour) => lists[kind].push7(wall.x(along, 0), y, wall.z(along, 0),
    Math.atan2(wall.z(0, 1) - wall.z(0, 0), wall.x(0, 1) - wall.x(0, 0)), width, height, tintOf(colour));
  // 생성 함수 안에서 돌면 최적화가 늦어 좌표마다 수를 새로 담는다. 건물 하나의 일은 보통 함수로 둔다.
  function building(item) {
    if (replaced.has(item.id) || item.heightM < 2.6 || item.roof === 'hanok') return;
    const palette = paletteOf(item);
    const seed = hashId(item.id), { count, height } = storeys(item), roofY = item.baseY + item.heightM, year = item.year ?? 0, floors = item.floors || count;
    const trading = isTrading(item), house = residential.test(item.use ?? '') || ['house', 'apartments', 'residential'].includes(item.role);
    const tower = isTower(item) || palette.pattern === 'tower';
    // 설정이 있는 건물의 창은 셰이더와 같은 치수(windows.json)를 읽는다. 아파트는 긴 벽의 세 칸마다 한 칸이 벽 띠이고 측벽(9 m 안)은 계단실 창 한 줄뿐이다.
    const facade = item.settings?.facade ? skinOf(item) : undefined;
    const skinned = facade ? { kind: kindById(facade.exterior.window), bay: bayOf(item, facade.exterior), apartment: facade.skin[3] === 1 } : undefined;
    if (skinned && !skinned.kind.rect) return;
    // 띠창과 커튼월은 층마다 이어진 유리다. 창턱과 윗틀은 그 유리의 아래와 위에 붙는다(설정이 없는 건물의 그림은 27과 7).
    const ribbon = palette.pattern === 'glass' || skinned?.kind.id === 'ribbon', [foot, head] = skinned ? [skinned.kind.rect.y + skinned.kind.rect.height, skinned.kind.rect.y] : [27, 7];
    const rect = skinned?.kind.rect ?? paintedRect, bay = skinned?.bay ?? 1, period = facadeGrid.width * bay;
    const older = !year || year < 2000, low = floors <= 5 && !tower;
    // Walls with a shop front or the pillars of a raised villa have no windows on the ground floor; nor does a door.
    const fronts = frontsOf(item, street, built, faced);
    shopWalls.clear(); doors.clear(); boards.clear();
    if (trading) {
      // 필로티로 들어 올린 건물은 가게 정면이 없고, 벽의 첫 층이 건물의 2층이다.
      if (!item.pilotis) for (let i = 0; i < fronts.length && i < 3; i++) shopWalls.add(fronts[i].index);
      // The sign of a shop upstairs hangs on the main front between the windows of its floor and of the floor below.
      for (const [level] of item.shops ?? []) if (fronts.length && level > 1 && level <= 5) boards.add(boardKey(fronts[0].index, level));
    } else if (fronts.length) {
      const door = doorOf(item, fronts, seed, { ground, built, faced });
      if (door?.raised) shopWalls.add(door.index);
      else if (door) doors.set(door.index, door.middle);
    }
    // 기단이 1층 창의 아래쪽을 가린 건물에서는 1층 창틀이 기단 윗면에서 시작한다.
    const above = skinned ? glassAbove(item, skinned.kind.rect) : 0, closed = above === Infinity, onBase = (storey, y) => storey === 0 && above ? Math.max(y, item.baseY + above) : y;
    // 돌 테두리는 외벽 목록의 trim 색, 금속 틀은 frame 색 그대로다. 벽돌과 회벽 계열이 아닌 벽에는 돌 테두리 없이 얇은 금속 틀을 단다(표현 규칙).
    const ringed = !facade || /brick|stucco/.test(facade.exterior.finish), frameTint = tintScratch.set(ribbon || !ringed ? palette.frame : palette.trim);
    const signs = signSpots(item, fronts, ground);
    for (let index = 1; index < item.ring.length; index++) {
      const wall = wallFrame(item.ring[index - 1], item.ring[index]);
      if (wall.length < 2.6 || faced(wall)) continue;
      // A wall whose outside is the building itself carries nothing.
      if (built(wall.x(wall.length / 2, .6), wall.z(wall.length / 2, .6)) === item) continue;
      const wallKey = hashMore(hashId(item.id), ':'), key = hashNumber(wallKey, index);
      // 땅에 잘리거나 묻혀 판으로 막은 1층 창이다(factory/base-course.js).
      const shut = skinned ? shutWindows(item, item.ring[index - 1], item.ring[index], skinned.kind.rect, bay, skinned.apartment, ground) : noFronts;
      // 창마다의 값은 'id:벽:왼쪽:칸:층' 의 해시다. 글을 잇지 않고 앞부분의 해시에 이어 센다.
      const stem = hashMore(key, ':');
      if (low && wall.length > 6 && key % 3 !== 1) {
        const along = key % 2 ? .3 : wall.length - .3, px = wall.x(along, .5), pz = wall.z(along, .5), foot = Math.max(ground(px, pz), item.baseY) - .3;
        if (!built(px, pz)) put('pipe', wall, along, foot, 1, roofY + .7 - foot, pipeColours[key % pipeColours.length]);
      }
      // A ribbon's sill and head run the length of the wall on every storey above the shop fronts and neighbours.
      if (ribbon) {
        const wx = wall.x(wall.length / 2, .6), wz = wall.z(wall.length / 2, .6), next = built(wx, wz), cover = next ? next.baseY + next.heightM + 1 : -Infinity, floor = ground(wx, wz);
        for (let storey = 0; storey < count; storey++) {
          const turn = storey % 3, row = 2 - turn;
          const bottom = onBase(storey, level(item, height, storey - turn, row * 42 + foot)), top = level(item, height, storey - turn, row * 42 + head);
          if (top > roofY - .25 || bottom < Math.max(floor + .2, cover) || (storey === 0 && (closed || shut.length || shopWalls.has(index)))) continue;
          put('band', wall, wall.length / 2, bottom, wall.length - .1, top - bottom, frameTint);
        }
      }
      for (let left = 0; left < wall.length; left += period) {
        const across = hashMore(hashMore(stem, String(left)), ':');
        for (let column = 0; column < facadeGrid.columns; column++) {
          if (skinned?.apartment) { const global = Math.round(left / period) * facadeGrid.columns + column; if (wall.length < 9 ? global % facadeGrid.columns !== 0 : global % 3 === 2) continue; }
          const half = skinned ? rect.width * metre * bay / 2 : .85, drawn = left + (column * 25 + rect.x + rect.width / 2) * metre * bay;
          // A window the end of the wall cuts gets parts as wide as the piece of it that shows.
          const from = Math.max(.05, drawn - half), to = Math.min(wall.length - .05, drawn + half), part = (to - from) / (skinned ? 2 * FRAME.outer : 1.7);
          if (part < .3) continue;
          const centre = (from + to) / 2, whole = part > .999;
          // Nothing hangs where the wall meets a neighbour, up to the neighbour's roof.
          const wx = wall.x(centre, .6), wz = wall.z(centre, .6), next = built(wx, wz), cover = next ? next.baseY + next.heightM + 1 : -Infinity;
          const floor = ground(wx, wz), pitch = 25 * metre * bay, paneOf = storey => hashNumber(hashMore(hashNumber(across, column), ':'), storey);
          // 간판에 걸려 위로 옮긴 실외기가 있는 층. 그 아래 층의 것이 다시 그 자리에 가지 않는다.
          let lifted = 0;
          for (let storey = 0; storey < count; storey++) {
            const turn = storey % 3, row = 2 - turn, block = storey - turn;
            const bottom = onBase(storey, level(item, height, block, row * 42 + rect.y + rect.height)), top = level(item, height, block, row * 42 + rect.y), tall = top - bottom;
            if (top > roofY - .25 || bottom < Math.max(floor + .2, cover)) continue;
            if (storey === 0 && (closed || shut.some(([a, b]) => a < centre && centre < b) || shopWalls.has(index) || (doors.has(index) && Math.abs(doors.get(index) - centre) < 1.9))) continue;
            if (ribbon) {
              const low = onBase(storey, level(item, height, block, row * 42 + foot));
              if (whole) put('fin', wall, centre, low, 1, level(item, height, block, row * 42 + head) - low, frameTint);
              continue;
            }
            const pane = paneOf(storey);
            put(ringed ? 'frame' : 'rim', wall, centre, bottom, part, tall, frameTint);
            // Guards on the low windows of older houses; brick walls already paint them on every other column.
            const painted = palette.pattern === 'brick' && column % 2 === 0;
            if (house && older && low && storey <= 1 && !painted && pane % 3) put('guard', wall, centre, bottom, part, tall, guardColours[pane % guardColours.length]);
            else if (house && !older && floors >= 3 && floors <= 6 && storey >= 1 && pane % 4 === 0 && !onSign(signs, index, centre - .92 * part, centre + .92 * part, bottom - .09, bottom + .62)) put('rail', wall, centre, bottom, part, 1, railColours[(seed >>> 3) % railColours.length]);
            // Blade signs of the shops upstairs stand out of both ends of the main front.
            const blade = trading && boards.size && index === fronts[0]?.index && (centre < 1.5 || centre > wall.length - 1.5);
            if (older && low && storey >= (trading ? 1 : 0) && !blade && !boards.has(boardKey(index, storey + 1)) && pane % 20 < 7 && !onSign(signs, index, centre - .98 * part, centre + .98 * part, top - .22, top + .14)) put('hood', wall, centre, top + .14, part, 1, hoodColours[(seed + pane % 2) % hoodColours.length]);
            // Condensers under some windows, none on towers; a cut window needs room for the whole unit.
            const share = house ? 2 : 3;
            if (tower || floors > 10 || storey < 1 || pane % 9 >= share || boards.has(boardKey(index, storey))) continue;
            const shift = (pane % 5 - 2) * .12, y = bottom - .66, colour = unitColours[pane % unitColours.length];
            if (centre + shift <= .45 || centre + shift + .45 >= wall.length) continue;
            if (unitFits(signs, index, wall, centre + shift, y)) { put('unit', wall, centre + shift, y, 1, 1, colour); continue; }
            // 가게 간판에 걸리는 실외기는 옆 창과의 가운데를 넘지 않는 데까지 옆으로, 안 되면 비어 있는 위층 창 밑으로 옮긴다. 자리가 없으면 달지 않는다.
            const room = Math.min(.7, pitch / 2 - .45);
            let side = 0;
            for (let step = .12; step <= room && !side; step += .12) side = unitFits(signs, index, wall, centre + step, y) ? step : unitFits(signs, index, wall, centre - step, y) ? -step : 0;
            if (side) { put('unit', wall, centre + side, y, 1, 1, colour); continue; }
            for (let up = Math.max(storey, lifted) + 1; up < count; up++) {
              const over = level(item, height, up - up % 3, (2 - up % 3) * 42 + rect.y + rect.height) - .66;
              if (level(item, height, up - up % 3, (2 - up % 3) * 42 + rect.y) > roofY - .25) break;
              if (paneOf(up) % 9 < share || boards.has(boardKey(index, up)) || !unitFits(signs, index, wall, centre + shift, over)) continue;
              put('unit', wall, centre + shift, over, 1, 1, colour);
              lifted = up;
              break;
            }
          }
        }
      }
    }
  }
  for (const item of buildings) {
    yield;
    building(item);
  }
  const made = {};
  for (const kind in lists) made[kind] = lists[kind].values.slice(0, lists[kind].length);
  spareLists.push(lists);
  return made;
}

/** 처음에 잡는 자리. 서울 762조각의 건물에 게시 설정을 넣고 벽 물건을 모두 놓아, 종류마다 그리는 거리의 원 안에 드는 가장 많은 수를 센 값이다(tools/facade-capacity.mjs).
 * 가게 정면에 가린 것과 모형이 대신하는 건물을 빼지 않은 상한이라 전투 중에 다시 만들지 않는다. 건물 자료나 설정이 바뀌면 facade-capacity.test.js가 다시 세라고 실패한다. */
export const facadeCapacity = counted.capacity;

/** 광주시 556조각에서 같은 방법으로 센 상한: 창틀 7,299, 문설주 1,179, 방범창 412, 난간 968, 차양 2,189, 창턱 313, 실외기 2,051, 선홈통 524. */
export const gwangjuFacadeCapacity = { frame: 7304, rim: 8, fin: 1184, guard: 416, rail: 968, hood: 2192, band: 320, unit: 2056, pipe: 528 };

/** The props of every built part of the map, put in their instanced meshes for what is around a close camera.
 * Lists come in the metres of their tile with its place in the scene; they are filled again when the camera moves or turns. */
export function makeFacadeProps(capacity) {
  return makePropBatch(propKinds, shapes, casting, 'Wall props', { capacity });
}

/** 전차나 카메라가 이만큼(m) 움직이면 묶음을 다시 채운다. */
const moved = 5;

/** 놓은 것을 나눠 두는 칸의 크기(m). 다시 채울 때 전차 둘레의 칸만 훑는다. 창틀은 70m 안만 그리는데 조각은 960m라, 나누지 않으면 6만 개를 모두 잰다. */
const cellSize = 96, none = new Float32Array(0);
/** 나누는 동안 물건마다의 칸 번호를 적는 자리. 조각을 지을 때마다 다시 쓴다. */
let homes = new Uint16Array(4096);

/** `lists`를 칸마다 나눈다. 칸마다 종류별 목록과 그 칸에 든 것의 테두리를 돌려준다. `[east, south]`는 조각의 자리다. */
function byCell(lists, [east, south]) {
  const cells = [], numbers = new Map(), kinds = Object.keys(lists);
  for (const kind of kinds) {
    const list = lists[kind], count = list.length / stride;
    if (homes.length < count) homes = new Uint16Array(count * 1.5 | 0);
    let last = NaN, number = 0;
    for (let i = 0, at = 0; i < count; i++, at += stride) {
      list[at] += east;
      list[at + 2] += south;
      // 담긴 값(32비트)을 다시 읽는다. 더한 값 그대로 테두리를 재면 가장자리의 물건이 테두리 밖으로 나간다.
      const x = list[at], z = list[at + 2], key = Math.floor(x / cellSize) * 65536 + Math.floor(z / cellSize);
      if (key !== last) {
        last = key;
        number = numbers.get(key) ?? cells.length;
        if (number === cells.length) {
          numbers.set(key, number);
          cells.push({ lists: Object.fromEntries(kinds.map(each => [each, none])), box: [Infinity, Infinity, -Infinity, -Infinity], held: 0, from: 0 });
        }
      }
      const cell = cells[homes[i] = number], { box } = cell;
      cell.held++;
      if (x < box[0]) box[0] = x;
      if (z < box[1]) box[1] = z;
      if (x > box[2]) box[2] = x;
      if (z > box[3]) box[3] = z;
    }
    const sorted = new Float32Array(list.length);
    let start = 0;
    for (const cell of cells) {
      cell.from = start;
      if (cell.held) cell.lists[kind] = sorted.subarray(start, start += cell.held * stride);
      cell.held = 0;
    }
    for (let i = 0, read = 0; i < count; i++) {
      const cell = cells[homes[i]];
      for (let k = 0; k < stride; k++) sorted[cell.from++] = list[read++];
    }
  }
  return cells.map(({ lists, box }) => ({ lists, box }));
}

/** 가림 번호를 얹는 묶음에서 색 번호가 쓰는 칸 수. 가림 번호 65,535까지 32비트 실수에 그대로 담긴다. */
export const coverStep = 128;

/** `capacity` 는 종류마다 처음 잡는 자리다. `covered` 는 건물과 함께 걷히는 묶음의 색 목록이다. 그 묶음은 색 번호 칸에 `색 + coverStep × 가림 번호`를 받아, 건물을 걷을 때 그 건물의 것도 함께 걷힌다. */
export function makePropBatch(ranges, models, casters, name, { capacity: seats = {}, covered = false, roughness = .74 } = {}) {
  const group = new THREE.Group(), owners = new Map(), kinds = Object.entries(ranges), material = new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness });
  if (touch) keepThin(material, 'boxes');
  // 조각마다 지금 감춘 건물과 그 물건. 감춘 것은 목록에 남기고 색 번호만 음수로 바꾼다.
  const veiled = new Map();
  group.name = name;
  const meshes = {}, geometries = {};
  for (const kind of Object.keys(ranges)) geometries[kind] = models[kind]();
  const made = (kind, capacity) => {
    meshes[kind]?.removeFromParent();
    meshes[kind]?.dispose();
    const mesh = new THREE.InstancedMesh(geometries[kind], material, capacity);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (covered) geometries[kind].setAttribute('coverOwner', new THREE.InstancedBufferAttribute(new Uint16Array(capacity), 1));
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.castShadow = casters.has(kind);
    mesh.receiveShadow = true;
    mesh.layers.set(detailLayer);
    orderThin(mesh);
    mesh.name = name + ' ' + kind;
    // 로딩에서는 담긴 것이 없어도 하나를 그려 화면·그림자 셰이더를 준비한다. 빈 칸의 행렬은 0 이라 화면에 남지 않는다.
    mesh.userData.reserved = true;
    group.add(mesh);
    return meshes[kind] = mesh;
  };
  for (const kind of Object.keys(ranges)) made(kind, seats[kind] ?? 256);
  const anchor = new THREE.Vector3(Infinity, 0, 0), facing = new THREE.Vector3(), heading = new THREE.Vector3();
  const lens = new THREE.Vector3(), sight = new THREE.Frustum(), widened = new THREE.Matrix4(), ball = new THREE.Sphere();
  const sizes = Object.fromEntries(kinds.map(([kind]) => { geometries[kind].computeBoundingSphere(); const { center, radius } = geometries[kind].boundingSphere; return [kind, center.length() + radius]; }));
  let changed = true, wasBattle = false;

  /** 카메라의 시야를 `margin` 라디안씩 넓힌다. 다시 채우기 전까지 카메라가 도는 만큼을 덮는다. */
  function widen(camera, margin) {
    const { elements } = widened.copy(camera.projectionMatrix), half = Math.atan(1 / elements[0]), rise = Math.atan(1 / elements[5]);
    elements[0] = 1 / Math.tan(Math.min(1.45, half + margin));
    elements[5] = 1 / Math.tan(Math.min(1.45, rise + margin));
    sight.setFromProjectionMatrix(widened.multiply(camera.matrixWorldInverse));
  }

  /** `reach` 는 전투에서는 전차, 그 밖에는 카메라에서 잰다. 건물과 함께 걷히는 묶음(`covered`)은 카메라의 시야에 드는 것을 모두 담는다.
   * 나머지는 전차 뒤쪽을 뺀다. 전차를 가려 옅어진 건물에 달린 것이 허공에 남기 때문이다. */
  function fill(camera, centre, battle) {
    const { x: ex, z: ez } = centre, framed = covered && camera.isPerspectiveCamera, margin = battle ? .58 : .45;
    if (framed) widen(camera, margin);
    // What lies well behind the lens is left out; the margin covers a turn until the next fill.
    const halfWidth = camera.isPerspectiveCamera ? Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + margin : Math.PI;
    const flat = camera.isPerspectiveCamera ? Math.hypot(heading.x, heading.z) : 0, cone = Math.cos(Math.min(Math.PI, halfWidth));
    const [fx, fz] = flat > .35 ? [heading.x / flat, heading.z / flat] : [0, 0];
    for (const [kind, reach] of kinds) {
      let mesh = meshes[kind], count = 0;
      for (const parts of owners.values()) for (const { lists, box } of parts) {
        if (Math.max(box[0] - ex, ex - box[2], 0) > reach || Math.max(box[1] - ez, ez - box[3], 0) > reach) continue;
        const list = lists[kind];
        for (let at = 0; at < list.length; at += stride) {
          const dx = list[at] - ex, dz = list[at + 2] - ez, square = dx * dx + dz * dz;
          if (square > reach * reach || list[at + 6] < 0) continue;
          if (!framed) { if (square > 144 && flat > .35 && dx * fx + dz * fz < cone * Math.sqrt(square)) continue; }
          else {
            ball.center.set(list[at], list[at + 1], list[at + 2]);
            ball.radius = sizes[kind] * Math.max(1, list[at + 4], list[at + 5]) + moved;
            if (!sight.intersectsSphere(ball)) continue;
          }
          if (count >= mesh.instanceMatrix.count) mesh = grow(kind, mesh, count);
          write(mesh, count++, list, at);
        }
      }
      const slots = battle && !touch ? Math.max(mesh.userData.slots ?? 0, Math.min(mesh.instanceMatrix.count, Math.ceil(count / 8) * 8)) : count;
      mesh.userData.slots = battle ? slots : 0;
      for (let i = count; i < slots; i++) mesh.instanceMatrix.array[i * 16 + 12] = 1e7;
      mesh.count = slots;
      mesh.visible = slots > 0;
      // 자리를 넉넉히 잡은 묶음에서 쓰는 앞부분만 보낸다.
      send(mesh.instanceMatrix, slots * 16);
      send(mesh.instanceColor, slots * 3);
      if (covered) send(mesh.geometry.attributes.coverOwner, slots);
    }
    group.visible = true;
  }

  function send(attribute, length) {
    attribute.clearUpdateRanges();
    if (length) attribute.addUpdateRange(0, length);
    attribute.needsUpdate = true;
  }

  function grow(kind, mesh, count) {
    const veils = covered && geometries[kind].attributes.coverOwner.array.slice(0, count);
    const larger = made(kind, Math.max(256, mesh.instanceMatrix.count * 2));
    larger.instanceMatrix.array.set(mesh.instanceMatrix.array.subarray(0, count * 16));
    larger.instanceColor.array.set(mesh.instanceColor.array.subarray(0, count * 3));
    if (veils) larger.geometry.attributes.coverOwner.array.set(veils);
    return larger;
  }

  function write(mesh, slot, list, at) {
    const m = mesh.instanceMatrix.array, o = slot * 16, ox = Math.cos(list[at + 3]), oz = Math.sin(list[at + 3]), sx = list[at + 4], sy = list[at + 5];
    // x runs against the wall's own direction so that x, y and the outward z turn the right way round.
    m[o] = oz * sx; m[o + 1] = 0; m[o + 2] = -ox * sx; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = sy; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = ox; m[o + 9] = 0; m[o + 10] = oz; m[o + 11] = 0;
    m[o + 12] = list[at]; m[o + 13] = list[at + 1]; m[o + 14] = list[at + 2]; m[o + 15] = 1;
    const value = list[at + 6], tint = covered ? covered[value % coverStep] : tints[value];
    if (covered) mesh.geometry.attributes.coverOwner.array[slot] = value / coverStep;
    mesh.instanceColor.array[slot * 3] = tint.r; mesh.instanceColor.array[slot * 3 + 1] = tint.g; mesh.instanceColor.array[slot * 3 + 2] = tint.b;
  }

  function mark(part, entries, on) {
    const { box } = part;
    for (const kind in entries) {
      const list = part.lists[kind], sought = entries[kind];
      for (let e = 0; e < sought.length; e += stride) if (sought[e] >= box[0] && sought[e] <= box[2] && sought[e + 2] >= box[1] && sought[e + 2] <= box[3]) for (let at = 0; at < list.length; at += stride) {
        if (list[at] !== sought[e] || list[at + 1] !== sought[e + 1] || list[at + 2] !== sought[e + 2] || list[at + 3] !== sought[e + 3] || list[at + 4] !== sought[e + 4]) continue;
        if ((list[at + 6] < 0) === on) continue;
        list[at + 6] = -1 - list[at + 6];
        changed = true;
      }
    }
  }

  return {
    group, material,
    /** 마지막으로 채운 가운데. 가려져 있으면 x 가 무한대다. */
    centre: anchor,
    /** Adds what was placed in one part of the map, in the metres of the tile at `offset`. They are kept by cell, each with its own lists and box;
     * `remove(owner)` takes all of an owner's parts away again. */
    add(owner, offset, lists) {
      const cells = byCell(lists, offset);
      if (!cells.length) return;
      if (!owners.has(owner)) owners.set(owner, []);
      owners.get(owner).push(...cells);
      for (const entries of veiled.get(owner)?.values() ?? []) for (const cell of cells) mark(cell, entries, true);
      changed = true;
    },
    remove(owner) { veiled.delete(owner); if (owners.delete(owner)) changed = true; },
    /** 한 건물의 것을 감춘다(전투에서 층 묶음으로 떼어 낸 동안과 무너진 뒤). `entries` 는 그 건물만 조각 안 좌표로 다시 놓은 목록이며 여기서 조각 위치를 더한다. */
    veil(owner, offset, key, entries) {
      for (const list of Object.values(entries)) for (let at = 0; at < list.length; at += stride) { list[at] += offset[0]; list[at + 2] += offset[1]; }
      let kept = veiled.get(owner);
      if (!kept) veiled.set(owner, kept = new Map());
      kept.set(key, entries);
      for (const part of owners.get(owner) ?? []) mark(part, entries, true);
    },
    unveil(owner, key) {
      const entries = veiled.get(owner)?.get(key);
      if (!entries) return;
      veiled.get(owner).delete(key);
      for (const part of owners.get(owner) ?? []) mark(part, entries, false);
    },
    /** 무너진 건물의 벽에 달린 것을 뺀다(전투). `test` 는 지도 좌표의 한 점이 그 건물 것인지 답한다. */
    drop(owner, [x0, z0, x1, z1], test) {
      for (const part of owners.get(owner) ?? []) {
        const { lists, box } = part;
        if (box[0] > x1 || box[2] < x0 || box[1] > z1 || box[3] < z0) continue;
        for (const kind in lists) {
          // 남는 것을 앞으로 당겨 적고 뒤를 잘라 낸다.
          const list = lists[kind];
          let kept = 0;
          for (let at = 0; at < list.length; at += stride) {
            if (test(list[at], list[at + 2])) continue;
            if (kept !== at) for (let i = 0; i < stride; i++) list[kept + i] = list[at + i];
            kept += stride;
          }
          if (kept === list.length) continue;
          lists[kind] = list.subarray(0, kept);
          changed = true;
        }
      }
    },
    update(camera, centre = camera.isPerspectiveCamera && !camera.userData.mapHigh ? camera.position : null, battle = false) {
      if (!centre || !Number.isFinite(centre.x)) { group.visible = false; anchor.set(Infinity, 0, 0); return; }
      camera.getWorldDirection(facing);
      if (battle === wasBattle && !changed && centre.distanceTo(anchor) < moved && (!covered || camera.position.distanceTo(lens) < moved) && facing.angleTo(heading) < .14) return;
      changed = false;
      anchor.copy(centre);
      lens.copy(camera.position);
      heading.copy(facing);
      wasBattle = battle;
      fill(camera, centre, battle);
    },
    /** How many props are drawn now, for measuring. */
    counts: () => Object.fromEntries(Object.entries(meshes).map(([kind, mesh]) => [kind, mesh.visible ? mesh.count : 0])),
    /** Bytes of the placed lists and of the instance buffers, for measuring. */
    bytes: () => ({ lists: [...owners.values()].flat().reduce((sum, { lists }) => sum + Object.values(lists).reduce((a, list) => a + list.byteLength, 0), 0),
      instances: Object.values(meshes).reduce((sum, mesh) => sum + mesh.instanceMatrix.array.byteLength + mesh.instanceColor.array.byteLength, 0) }),
    dispose() {
      for (const mesh of Object.values(meshes)) mesh.dispose();
      for (const geometry of Object.values(geometries)) geometry.dispose();
      material.dispose();
    },
  };
}
