// 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 창 없는 벽의 세로 현수막, 광장과 넓은 보도의 바닥 현수막, 돌출 전광판, 애드벌룬의 자리를 조각 하나에서 고른다. 자리 도구(ground-sites.mjs)가 규칙 자리의 마지막 단계에서 부른다.
import { goodsAround, goodsHit, goodsSpare } from './roof-goods.mjs';
import { carriageways } from './stand-clear.mjs';
import { areaIndex } from '../../src/mapped/area-index.js';
import { inStop, stopSites } from '../../src/mapped/stop-sites.js';
import { backGap, bladeOut, canonical, lift } from '../../src/ads/ground-parts.js';
import { partsHash } from '../../src/mapped/building-settings.js';
import { skinOf } from '../../src/world-real/factory/exterior.js';
import windows from '../../src/world-real/factory/windows.json' with { type: 'json' };
import { inPocket, pocketPlans } from '../../src/world-real/pocket-parks.js';
import { groundsPlans, onGrounds } from '../../src/world-real/grounds.js';
import { seoulPlans } from '../../src/world-real/seoul-landmarks.js';
import { frontAt, insideOf, roofAt } from './real-shapes.mjs';

const area = ring => Math.abs(ring.reduce((sum, [x, z], i) => { const [nx, nz] = ring[(i + 1) % ring.length]; return sum + x * nz - nx * z; }, 0)) / 2;
const spin = ring => ring.slice(1).reduce((sum, [x, z], i) => sum + ring[i][0] * z - x * ring[i][1], 0);
// 구역 이름만 있는 기록. 땅 위에 그려지는 것이 없다.
const paperOnly = new Set(['admin_area', 'sheet_area', 'zoning', 'planned_road', 'junction', 'interchange']);

/** 지도 외벽 셰이더(world-real/factory/facade-skin.js)가 창을 그리는 칸의 너비(m)와 칸 안 창의 좌우 끝. 설정이 없거나 부품 모형인 건물은 undefined. */
export function columnsOf(item) {
  if (partsHash(item.settings)) return undefined;
  const made = skinOf(item);
  if (!made) return undefined;
  const { skin, window } = made, kind = windows[window], wide = 2.4 * Math.max(.5, skin[2] / 20);
  return { wide, rect: kind.rect && [kind.rect.x / 25 * wide, (kind.rect.x + kind.rect.width) / 25 * wide], apartment: skin[3] === 1 };
}
/** 벽(윤곽의 변 하나)에서 창이 없는 폭 [시작, 끝](변의 첫 점에서 잰 m). 아파트의 9m 미만 측벽은 다섯 칸마다 한 칸에만 창이 있다. */
export function blankSpan(item, length) {
  const columns = columnsOf(item);
  if (!columns) return undefined;
  if (!columns.rect) return [0, length];
  if (!columns.apartment || length >= 9) return undefined;
  return [columns.wide, Math.min(length, 5 * columns.wide)];
}

export function clothSites({ id, data, shapes, rule, half, add, drop, spaced, buildingAt, builtAt, nearestRoad, wallAt, viewsOf, frontOf, screensUsed, stores, sites, terrainAt, skip, inZone }) {
  const facingOf = n => Math.atan2(n[0], n[1]);
  /** 윤곽의 변마다: 밖에서 본 벽과, 변의 첫 점에서 잰 거리를 벽 가운데에서 오른쪽으로 잰 거리로 바꾸는 함수. */
  const edgesOf = item => item.ring.slice(1).flatMap((b, k) => {
    const a = item.ring[k], outward = spin(item.ring) <= 0, wall = outward ? wallAt(item, a, b) : wallAt(item, b, a);
    return wall.length > 1 ? [{ ...wall, across: s => outward ? s - wall.length / 2 : wall.length / 2 - s }] : [];
  });
  const onWall = ({ mid, n }, u, out) => [mid[0] + n[1] * u + n[0] * out, mid[1] - n[0] * u + n[1] * out];
  const inTile = ([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < half + 12;
  const usable = item => item.ring?.length && !shapes.absent.has(item.id) && !shapes.owned.has(item.id) && !shapes.barred(item) && !skip.has(item.id);

  // 5a) 창 없는 벽의 세로 현수막: 큰 길에서 보이고 앞이 트인 벽부터.
  const blanks = [];
  for (const item of data.structures.buildings) {
    if (!usable(item) || item.heightM < rule.clothHeight || !columnsOf(item)) continue;
    const reach = nearestRoad(item.point);
    if (!reach || reach.away > rule.clothRoad + 60) continue;
    for (const wall of edgesOf(item)) {
      const span = blankSpan(item, wall.length);
      if (!span || !inTile(wall.mid) || wall.open < rule.clothOpen || wall.road > rule.clothRoad || wall.score < .3) continue;
      const [a, b] = [Math.max(span[0] + .15, rule.clothCorner), Math.min(span[1] - .15, wall.length - rule.clothCorner)], wide = Math.min(rule.cloth[0], b - a);
      if (wide >= rule.clothLeast) blanks.push({ item, wall, wide, middle: wall.across((a + b) / 2), value: wall.score * wide / (1 + wall.road / 60) });
    }
  }
  let count = 0;
  for (const { item, wall, wide, middle } of blanks.sort((a, b) => b.value - a.value)) {
    if (count >= rule.clothsPerTile) break;
    if (!spaced(id, wall.mid, rule.clothSpacing, site => site.kind === 'wall-cloth')) continue;
    // 같은 건물의 두 날개가 맞닿은 틈의 벽은 밖에서 보이지 않는다.
    if ([.25, 1.2, 4].some(d => [-wide / 2, 0, wide / 2].some(u => builtAt(...onWall(wall, middle + u, d))))) { drop('벽 앞이 건물인 창 없는 벽'); continue; }
    const view = viewsOf(item, wall), tall = Math.min(rule.cloth[1], wide * 2.6, item.heightM - rule.clothBottom - 1.5);
    let hung = false;
    if (view && tall >= wide * 1.4) for (let low = rule.clothBottom; low + tall <= item.heightM - 1 && low < rule.clothBottom + 12 && !hung; low += 2) {
      const front = frontOf(view, [middle - wide / 2, middle + wide / 2, item.baseY + low, item.baseY + low + tall]);
      if (front === undefined) continue;
      const [x, z] = onWall(wall, middle, front + rule.clothGap);
      add(id, 'wall-cloth', 'rule', 'rule/blank-wall', { at: [x, item.baseY + low + tall / 2, z], facing: facingOf(wall.n) }, [+wide.toFixed(2), +tall.toFixed(2)], { building: item.id, view: [wall.mid[0] + wall.n[0] * 25, wall.mid[1] + wall.n[1] * 25] });
      hung = true; count++;
    }
    if (!hung) drop('창 없는 벽에 튀어나온 것이 있어 현수막이 붙지 않음');
  }

  // 5b) 돌출 전광판: 큰 길을 보는 가게·사무실 벽의 창과 창 사이에 직각으로 단다.
  count = 0;
  const fronts = data.structures.buildings.filter(item => usable(item) && rule.uses.includes(item.use) && item.heightM >= rule.bladeHeight && !screensUsed.has(id + item.id) && columnsOf(item))
    .map(item => ({ item, road: nearestRoad(item.point) })).filter(({ road }) => road && road.away < rule.bladeRoad + 20).sort((a, b) => a.road.away - b.road.away);
  for (const { item } of fronts) {
    if (count >= rule.bladesPerTile) break;
    const columns = columnsOf(item);
    if (!spaced(id, item.point, rule.bladeSpacing, site => site.kind === 'blade-screen' || site.kind === 'wall-screen')) continue;
    const wall = edgesOf(item).filter(edge => inTile(edge.mid) && edge.length >= 5 && edge.score > .6 && edge.road < rule.bladeRoad).sort((a, b) => b.length - a.length)[0];
    if (!wall) continue;
    const size = item.heightM >= 20 ? rule.bladeBig : canonical['blade-screen'], [w, h] = size, scale = w / canonical['blade-screen'][0], deep = backGap['blade-screen'], view = viewsOf(item, wall);
    // 창 칸의 경계 가운데 벽 끝에서 1m 넘게 들어온 것. 창틀과 0.2m 넘게 떨어진 벽기둥이어야 한다.
    if (columns.rect && Math.min(columns.rect[0], columns.wide - columns.rect[1]) < deep / 2 + .02) { drop('돌출 전광판을 달 벽기둥이 없음'); continue; }
    let done = false;
    for (let k = 1; k * columns.wide < wall.length - .9 && !done; k++) {
      if (k * columns.wide < .9) continue;
      const u = wall.across(k * columns.wide);
      for (let low = rule.bladeBottom; low + h <= item.heightM - 1 && low <= rule.bladeBottom + 6 && !done; low += 1) {
        const y0 = item.baseY + low, strip = [u - deep / 2 - .1, u + deep / 2 + .1, y0 - .2, y0 + h + .2];
        if ([...insideOf(view.body, strip)].some(([, front]) => front > .3) || [...insideOf(view.signs, [strip[0] - .4, strip[1] + .4, strip[2] - .3, strip[3] + .3])].length) continue;
        const face = frontAt(view.body, u, y0 + h / 2, .3);
        if (!(face > -.3)) continue;
        const out = face + (bladeOut + .08) * scale + w / 2, [cx, cz] = onWall(wall, u, out);
        if ([.6, out, out + w / 2 + .5].some(d => builtAt(...onWall(wall, u, d)))) continue;
        // 앞면: 판의 오른쪽이 벽 바깥이다.
        const facing = Math.atan2(-wall.n[1], wall.n[0]), nx = Math.sin(facing), nz = Math.cos(facing);
        add(id, 'blade-screen', 'rule', 'rule/blade', { at: [cx + nx * deep / 2, y0 + h / 2, cz + nz * deep / 2], facing }, size, { building: item.id, view: [cx + nx * 14 + wall.n[0] * 2, cz + nz * 14 + wall.n[1] * 2] });
        screensUsed.add(id + item.id);
        done = true; count++;
      }
    }
    if (!done) drop('돌출 전광판 자리에 간판이나 튀어나온 것이 있음');
  }

  // 5c) 광장과 넓은 보도의 바닥 현수막.
  const walks = data.street.roadSurfaces.filter(shape => shape.role === 'sidewalk'), records = data.street.records ?? [];
  const off = [...carriageways(data), ...data.mobility.roads.filter(road => road.ring?.length && !road.recorded && road.role === 'steps'),
    ...(data.mobility.bridges ?? []), ...(data.mobility.bikePaths ?? []), ...data.street.crosswalks, ...(data.edge?.crosswalks ?? []), ...data.street.parkingLots, ...data.surface.water, ...data.surface.green, ...records.filter(row => row.ring && !paperOnly.has(row.role))].filter(shape => shape.ring?.length), paved = areaIndex(walks), blocked = areaIndex(off);
  const plots = data.structures.buildings.filter(item => item.plot?.length > 2).map(item => ({ ring: item.plot, holes: [] })), onPlot = areaIndex(plots);
  /** 폭이 1m가 안 되는 차도 조각까지 막는다: 막는 면과 건물의 윤곽선이 네모를 지나는가. */
  const edges = [...off, ...plots, ...data.structures.buildings, ...(data.edge?.buildings ?? [])].map(({ ring }) => ({ ring, box: [Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))] }));
  const crossed = (cx, cz, along, up, a, b) => edges.some(({ ring, box: [x0, z0, x1, z1] }) => x0 < cx + a + b && x1 > cx - a - b && z0 < cz + a + b && z1 > cz - a - b && ring.some((to, i) => {
    const from = ring[(i || ring.length) - 1], at = ([x, z]) => [(x - cx) * along[0] + (z - cz) * along[1], (x - cx) * up[0] + (z - cz) * up[1]], p = at(from), q = at(to);
    let t0 = 0, t1 = 1;
    for (const [k, size] of [[0, a], [1, b]]) {
      const d = q[k] - p[k];
      if (Math.abs(d) < 1e-9) { if (Math.abs(p[k]) > size) return false; continue; }
      const [m, n] = [(-size - p[k]) / d, (size - p[k]) / d];
      t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n));
    }
    return t0 <= t1;
  }));
  const stops = stopSites(data), atStop = inStop(stops), pockets = pocketPlans(data), atPocket = inPocket(pockets), atGrounds = onGrounds(groundsPlans(data, terrainAt, true)), models = seoulPlans(data, terrainAt).filter(plan => plan.point);
  const things = new Map(), square = 8, key = (x, z) => Math.floor(x / square) + ',' + Math.floor(z / square), note = (x, z, r) => { const name = key(x, z); (things.get(name) ?? things.set(name, []).get(name)).push([x, z, r]); };
  for (const list of [data.vegetation?.trees, data.edge?.trees, data.street.lamps, data.street.signals, data.street.stops, data.street.humps]) for (const { point } of list ?? []) note(...point, 1.3);
  for (const row of records) if (/sign_post|tower|vent|subway|station_exit/u.test(row.role)) note(...row.point, 1.5);
  const lines = [...data.street.fences, ...records.filter(row => /rail|platform|footbridge|stair|slope/u.test(row.role))].filter(row => row.path);
  for (const { path } of lines) for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s <= long; s += 1.5) note(a[0] + (b[0] - a[0]) * s / (long || 1), a[1] + (b[1] - a[1]) * s / (long || 1), 1.2); }
  const free = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < half - 1 && paved(x, z) && !blocked(x, z) && !builtAt(x, z) && !onPlot(x, z) && !atStop([x, z]) && !atPocket({ x, z }) && !atGrounds({ x, z }) && !inZone(x, z);
  const clearOf = (cx, cz, along, up, a, b) => {
    for (let i = Math.floor((cx - a - b - 2) / square); i <= Math.floor((cx + a + b + 2) / square); i++) for (let j = Math.floor((cz - a - b - 2) / square); j <= Math.floor((cz + a + b + 2) / square); j++) for (const [x, z, r] of things.get(i + ',' + j) ?? []) {
      const du = Math.max(0, Math.abs((x - cx) * along[0] + (z - cz) * along[1]) - a), dv = Math.max(0, Math.abs((x - cx) * up[0] + (z - cz) * up[1]) - b);
      if (Math.hypot(du, dv) < r) return false;
    }
    return true;
  };
  count = 0;
  const wideWalks = walks.filter(shape => area(shape.ring) >= rule.plazaArea).sort((p, q) => q.id.includes('/square/') - p.id.includes('/square/') || area(q.ring) - area(p.ring));
  for (const shape of wideWalks) {
    if (count >= rule.plazasPerTile) break;
    const xs = shape.ring.map(point => point[0]), zs = shape.ring.map(point => point[1]);
    let found;
    for (const [w, h] of rule.plaza) {
      for (let x = Math.min(...xs) + 3; x < Math.max(...xs) && !found; x += 3) for (let z = Math.min(...zs) + 3; z < Math.max(...zs) && !found; z += 3) {
        if (!free(x, z) || models.some(({ point }) => Math.hypot(point[0] - x, point[1] - z) < 30) || !spaced(id, [x, z], rule.plazaSpacing, site => site.kind === 'plaza-cloth')) continue;
        const road = nearestRoad([x, z]);
        if (!road || road.away > 90) continue;
        const [[ax, az], [bx, bz]] = road.segment, long = Math.hypot(bx - ax, bz - az) || 1, side = Math.sign((road.at[0] - x) * -(bz - az) + (road.at[1] - z) * (bx - ax)) || 1;
        // 판 아래쪽(글의 발치)이 큰 길을 본다.
        const face = [-(bz - az) / long * side, (bx - ax) / long * side], facing = Math.atan2(...face), along = [Math.cos(facing), -Math.sin(facing)], up = [-face[0], -face[1]];
        const a = w / 2 + rule.plazaEdge, b = h / 2 + rule.plazaEdge, spot = (u, v) => [x + along[0] * u + up[0] * v, z + along[1] * u + up[1] * v];
        let fits = true;
        // 1m마다 짚어 좁은 차도 조각도 놓치지 않는다. 가장자리부터 본다.
        const nu = Math.ceil(2 * a), nv = Math.ceil(2 * b);
        for (const [i, j] of [[0, 0], [nu, 0], [0, nv], [nu, nv]]) fits &&= free(...spot(-a + 2 * a * i / nu, -b + 2 * b * j / nv));
        for (let i = 0; i <= nu && fits; i++) for (let j = 0; j <= nv && fits; j++) fits = free(...spot(-a + 2 * a * i / nu, -b + 2 * b * j / nv));
        if (!fits || !clearOf(x, z, along, up, a - .5, b - .5) || crossed(x, z, along, up, a - .5, b - .5)) continue;
        const height = (u, v) => terrainAt(...spot(u, v)), y = height(0, 0), slope = (height(w / 2, 0) - height(-w / 2, 0)) / w, rise = (height(0, h / 2) - height(0, -h / 2)) / h;
        if (Math.hypot(slope, rise) > rule.plazaSlope) continue;
        const bed = [-1, 0, 1].flatMap(j => [-1, 0, 1].map(i => height(i * w / 2, j * h / 2) - y - slope * i * w / 2 - rise * j * h / 2));
        const surface = (u, v) => { const p = u / w * 2 + 1, q = v / h * 2 + 1, i = Math.min(1, Math.floor(p)), j = Math.min(1, Math.floor(q)), at = (m, n) => bed[n * 3 + m]; return y + slope * u + rise * v + (at(i, j) * (1 - p + i) + at(i + 1, j) * (p - i)) * (1 - q + j) + (at(i, j + 1) * (1 - p + i) + at(i + 1, j + 1) * (p - i)) * (q - j); };
        let worst = 0;
        for (let i = 0; i <= 12; i++) for (let j = 0; j <= 8; j++) { const u = (i / 12 - .5) * w, v = (j / 8 - .5) * h; worst = Math.max(worst, Math.abs(surface(u, v) - height(u, v))); }
        if (worst > rule.plazaFit) continue;
        found = { at: [x, y + rule.plazaLift, z], facing, slope, rise, bed, size: [w, h], view: [x + face[0] * (h / 2 + 6), z + face[1] * (h / 2 + 6)] };
      }
      if (found) break;
    }
    if (!found) continue;
    const { size, view, rise, bed, ...pose } = found;
    add(id, 'plaza-cloth', 'rule', 'rule/plaza', pose, size, { view, rise, bed });
    count++;
  }

  // 5d) 애드벌룬: 백화점과 큰 판매시설의 고른 옥상.
  const shops = [...stores, ...data.structures.buildings.filter(item => /판매/u.test(item.use ?? '') && item.ring?.length && area(item.ring) >= rule.balloonArea).sort((a, b) => area(b.ring) - area(a.ring))];
  for (const item of shops) {
    if (shapes.absent.has(item.id) || shapes.barred(item) || item.heightM < rule.balloonHeight[0] || item.heightM > rule.balloonHeight[1] || !spaced(id, item.point, rule.balloonSpacing, site => site.kind === 'balloon')) continue;
    const shape = shapes.shapeOf(item), road = nearestRoad(item.point);
    if (!shape || !road) continue;
    const toRoad = [road.at[0] - item.point[0], road.at[1] - item.point[1]], long = Math.hypot(...toRoad) || 1, [w, h] = canonical.balloon;
    const goods = goodsAround(item, data.structures.buildings, shapes, goodsSpare), facing = Math.atan2(...toRoad), poseAt = (x, top, z) => ({ at: [x, top + lift.balloon + h / 2, z], facing });
    let spot;
    for (let step = 24; step >= -24 && !spot; step -= 3) for (const aside of [0, 6, -6, 12, -12]) {
      const x = item.point[0] + toRoad[0] / long * step - toRoad[1] / long * aside, z = item.point[1] + toRoad[1] / long * step + toRoad[0] / long * aside, top = roofAt(shape, x, z);
      if (!(top > item.baseY + 6) || buildingAt(x, z)?.id !== item.id) continue;
      const around = [1.2, 4, 8].flatMap(r => Array.from({ length: 8 }, (_, k) => [x + Math.cos(k * Math.PI / 4) * r, z + Math.sin(k * Math.PI / 4) * r, r]));
      if (around.some(([px, pz, r]) => { const here = buildingAt(px, pz), high = here?.id === item.id ? roofAt(shape, px, pz) : here ? here.baseY + here.heightM : -Infinity; return r < 2 ? Math.abs(high - top) > .3 : high > top + 6; })) continue;
      if (sites.some(site => site.tile === id && site.building === item.id && Math.hypot(site.at[0] - x, site.at[2] - z) < 9)) continue;
      if (goodsHit({ kind: 'balloon', size: [w, h], ...poseAt(x, top, z) }, goods)) continue;
      spot = [x, top, z];
      break;
    }
    if (!spot) { drop('애드벌룬을 맬 고른 옥상이 없음'); continue; }
    add(id, 'balloon', 'rule', 'rule/balloon', poseAt(...spot), [w, h], { building: item.id, view: road.at });
  }
}
