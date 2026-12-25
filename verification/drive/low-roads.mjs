// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 작전의 네 길을 2m마다 밟으며, 머리 위 다리나 찻길 고가의 밑면까지 틈이 전차(8.9m)보다 낮은 거리를 센다. 4m 아래면 몸통이 상판을 뚫으므로 따로 센다. 철도 고가는 도로망을 구울 때 뺀다.
// 이어서 네 길과 성수·강남·을지로·이태원·회기·신림 사이 열세 구간을 자동 주행으로 달려 1.5m 넘게 떨어진 자리와 막힌 자리를 찾는다. 상판 끝이 비스듬히 맞닿은 틈은 틈 셈에 나오지 않고 달려야 나온다. 메모리를 2GB쯤 쓴다.
// 5초 넘게 3m를 못 나아간 자리와 0.5m 넘게 떨어진 자리는 표에만 적고 실패로 세지 않는다.
// 틈이 운영(v1.0.63)보다 어느 한쪽이라도 늘거나, 운영에 없던 4m 아래 자리가 생기거나, 운영에 없던 자리에서 떨어지거나, 막히면 1로 끝난다.
//   node verification/drive/low-roads.mjs
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { areaIndex } from '../../game-map/src/mapped/area-index.js';
import { deckDepth, withViaducts } from '../../game-map/src/mapped/viaducts.js';
import { tileFloors } from '../../game-map/src/mapped/way-floors.js';
import { tileGrounds } from '../../game-map/src/world-real/tile-grounds.js';
import { withTunnels } from '../../game-map/src/mapped/tunnel-mouths.js';
import { withBridges } from '../../game-map/src/mapped/bridge-grade.js';
import { lanePavingOf, withLanePaving } from '../../game-map/src/mapped/lane-paving.js';
import { withRoadPaving } from '../../game-map/src/mapped/road-paving.js';
import { tileLayers, tileScene } from '../../game-map/src/mapped/load-tiles.js';

export const tank = 8.9, body = 4, drop = 1.5, step = .5, pause = 5;
/** 운영(v1.0.63)에서 이 도구로 잰 [4m 아래, 8.9m 아래] 거리(m). */
export const live = { '짧은 길': [2, 10], '중간 길': [2, 10], '긴 길': [107, 193], '신림동 복귀': [0, 97] };
/** 운영에 있던 4m 아래 자리. 도시 격자 좌표(m)다. */
export const known = [[-17725, 4301], [-19383, -840], [-19330, -828], [-20212, 1459], [-19059, 2323], [-20610, 1212]];

/** 운영에서도 1.5m 넘게 떨어지던 자리. 같은 주행으로 쟀다. */
export const liveFalls = [[-7322, 1524], [-8821, 2319], [-10045, 3775], [-9295, 3215]];
const seongsu = 'seongsu_dong', gangnam = 'gangnam_teheran', euljiro = 'euljiro_3ga', itaewon = 'itaewon', hoegi = 'hoegi_kyunghee_univ', sillim = 'sillim_dong';
/** 작전의 네 길에 들지 않지만 고를 수 있는 구간. */
export const rides = [[seongsu, gangnam], [gangnam, seongsu], [seongsu, euljiro], [euljiro, seongsu], [seongsu, itaewon], [itaewon, seongsu], [gangnam, itaewon], [itaewon, gangnam], [hoegi, seongsu],
  // 정릉천교에서 내부순환로로 올라타 떨어지던 길과, 성수대교 북쪽의 언주로 고가에서 막히던 길이다.
  [gangnam, hoegi], [hoegi, gangnam], [sillim, seongsu], [seongsu, sillim]];

/** `floorsAt(x, z)` 는 그 자리 바닥들의 높이다. 전차는 앞에서 밟던 바닥보다 2m 넘게 높은 곳으로는 오르지 못한다. */
export function lowRoads(points, floorsAt) {
  const spots = [];
  let y, under4 = 0, under9 = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], length = Math.hypot(bx - ax, bz - az), count = Math.max(1, Math.ceil(length / 2));
    for (let j = 0; j < count; j++) {
      const x = ax + (bx - ax) * j / count, z = az + (bz - az) * j / count, floors = floorsAt(x, z);
      if (!floors.length) continue;
      const reach = floors.filter(v => y !== undefined && v < y + 2);
      y = reach.length ? Math.max(...reach) : Math.min(...floors);
      const over = floors.filter(v => v > y + 2), gap = Math.min(...over) - deckDepth.viaduct - y;
      if (!over.length || gap >= tank) continue;
      under9 += length / count;
      if (gap < body) under4 += length / count;
      let spot = spots.find(s => Math.hypot(s.x - x, s.z - z) < 30);
      if (!spot) spots.push(spot = { x, z, gap, metres: 0 });
      if (gap < spot.gap) Object.assign(spot, { x, z, gap });
      spot.metres += length / count;
    }
  }
  return { under4, under9, spots };
}

/** 운영과 견주어 나빠진 것을 적는다. 거리는 1m까지 같다고 본다. */
export function worse(name, { under4, under9, spots }) {
  const [was4, was9] = live[name], out = [];
  if (under4 > was4 + 1) out.push(`틈 4m 아래 ${was4}m → ${Math.round(under4)}m`);
  if (under9 > was9 + 1) out.push(`틈 8.9m 아래 ${was9}m → ${Math.round(under9)}m`);
  for (const { x, z, gap } of spots) if (gap < body && !known.some(([u, v]) => Math.hypot(u - x, v - z) < 45)) out.push(`운영에 없던 자리 (${Math.round(x)}, ${Math.round(z)}) 틈 ${gap.toFixed(1)}m`);
  return out;
}

/** 걸음마다 높이와 떨어지는 중인지를 받아, 떨어지기 시작한 자리와 떨어진 높이를 모은다. */
export function fallWatch() {
  const falls = [];
  let down, last;
  return { falls, step(x, y, z, falling) {
    if (falling && !down) down = { y: last ?? y, x, z };
    if (!falling && down) { if (down.y - y > step) falls.push({ x: down.x, z: down.z, metres: down.y - y }); down = undefined; }
    last = y;
  } };
}

/** 운영에 없던 1.5m 넘는 떨어짐인가. 자리는 도시 격자 좌표다. */
export const newFall = ({ x, z, metres }) => metres > drop && !liveFalls.some(([u, v]) => Math.hypot(u - x, v - z) < 45);

/** 남은 길을 3m 줄이는 데 5초 넘게 걸린 자리와 걸린 시간을 모은다. `step` 은 지금까지 못 줄인 시간(초)을 돌려준다. */
export function pauseWatch(clock) {
  const pauses = [];
  let least = Infinity, mark = clock, at;
  return { pauses, step(x, z, remaining, now) {
    if (remaining < least - 3) {
      if (now - mark > pause) pauses.push({ ...at, seconds: now - mark });
      least = remaining; mark = now; at = { x, z };
    }
    return now - mark;
  } };
}

/** 한 구간을 자동 주행으로 달린다. 1분 동안 3m를 줄이지 못하면 막힌 것이다. `notes` 는 실패로 세지 않고 적기만 하는 것이다. */
async function drive({ from, to, points }, { follow, field, navigation, tankRoot }, [ox, oz]) {
  const watch = fallWatch(), slow = pauseWatch(field.clock), limit = points.length * 32 / 8.4 * 3 + 120, out = [];
  const arrived = await follow(points, p => {
    watch.step(p.x, p.y, p.z, (tankRoot.userData.fall ?? 0) > 0);
    if (slow.step(p.x, p.z, navigation.remaining, field.clock) > 60) { out.push(`막힘 ${from} → ${to} (${Math.round(p.x - ox)}, ${Math.round(p.z - oz)})`); return false; }
  }, limit);
  if (!arrived && !out.length) out.push(`${from} → ${to} 도착하지 못함`);
  const spot = ({ x, z }) => `${from} → ${to} (${Math.round(x - ox)}, ${Math.round(z - oz)})`, falls = watch.falls.map(fall => ({ hard: newFall({ x: fall.x - ox, z: fall.z - oz, metres: fall.metres }), text: `떨어짐 ${fall.metres.toFixed(2)}m ${spot(fall)}` }));
  return {
    failed: [...out, ...falls.filter(fall => fall.hard).map(fall => fall.text)],
    notes: [...slow.pauses.map(one => `멈춤 ${one.seconds.toFixed(1)}초 ${spot(one)}`), ...falls.filter(fall => !fall.hard).map(fall => fall.text)],
  };
}

function cityFloors(index, base) {
  const at = path => new URL('../../game-map/' + path, import.meta.url), size = index.grid.size;
  const read = path => JSON.parse(existsSync(at(path)) ? readFileSync(at(path)) : gunzipSync(readFileSync(at(path + '.gz'))));
  const [bridges, tunnels, records, paving] = ['bridges', 'tunnel-paving', 'tunnel-records', 'road-paving'].map(name => read(`src/world-real/${name}.json`));
  const kept = new Map(), boxes = new Map();
  const tile = id => {
    if (kept.has(id)) return kept.get(id);
    const { layers } = index.tiles[id], file = `src/world-real/viaducts/${id}.json`;
    const scene = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(`${base}tiles/${id}/${name}-${layers[name][0].slice(0, 12)}.json`)])));
    if (existsSync(at(file))) withViaducts(scene, read(file));
    withTunnels(scene, tunnels[id], records[id]); withLanePaving(scene, lanePavingOf(id)); withBridges(scene, bridges[id] ?? {}); withRoadPaving(scene, paving[id]);
    const half = size / 2, xs = [-half, half], zs = [-half, half];
    for (const { ring } of scene.mobility.bridges) for (const [x, z] of ring) { xs.push(x); zs.push(z); }
    for (const { p } of scene.viaducts?.strips ?? []) for (const [lx, lz, rx, rz] of p) { xs.push(lx / 100, rx / 100); zs.push(lz / 100, rz / 100); }
    const span = list => list.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);
    boxes.set(id, [...span(xs), ...span(zs)]);
    if (kept.size > 24) kept.delete(kept.keys().next().value);
    kept.set(id, { floors: tileFloors(scene, tileGrounds(scene).roadAt), wet: areaIndex(scene.surface.water.filter(item => item.role === 'surface' || item.wide)) });
    return kept.get(id);
  };
  return (x, z) => {
    const col = Math.floor(x / size), row = Math.floor(z / size), u = x - (col + .5) * size, v = z - (row + .5) * size, found = [];
    let soil;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const id = `${col + i}_${row + j}`, p = u - i * size, q = v - j * size;
      if (!index.tiles[id]) continue;
      if (!boxes.has(id)) tile(id);
      const [west, east, north, south] = boxes.get(id);
      if (p < west || p > east || q < north || q > south) continue;
      for (const { y, floor } of tile(id).floors(p, q)) if (floor !== undefined) found.push(y); else if (!i && !j) soil = y;
    }
    // 상판이 땅에 붙은 들머리와 물 위에서는 상판만 본다.
    if (soil !== undefined && !found.some(y => y >= soil && y - soil < 3) && !(found.length && tile(`${col}_${row}`).wet(u, v))) found.push(soil);
    return found;
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const world = await import('./world.mjs'), { plans, routes, toScene } = world, { index } = await import('../../game-map/tools/battle-starts.mjs');
  const floorsAt = cityFloors(index, 'public/cities/seoul/'), [ox, oz] = toScene([0, 0]);
  let failed = false;
  for (const [name, order] of Object.entries(plans())) {
    const legs = routes(order), points = legs.flatMap(leg => leg.points.map(([x, z]) => [x - ox, z - oz])), result = lowRoads(points, floorsAt), found = worse(name, result), notes = [];
    const metres = points.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0, 0);
    for (const leg of legs) { const ride = await drive(leg, world, [ox, oz]); found.push(...ride.failed); notes.push(...ride.notes); }
    failed ||= found.length > 0;
    console.log(name, Math.round(metres) + 'm', `틈 4m 아래 ${Math.round(result.under4)}m`, `틈 8.9m 아래 ${Math.round(result.under9)}m`, found.length ? '실패: ' + found.join(', ') : '막힘 0, 운영에 없던 떨어짐 0, 통과');
    for (const { x, z, gap, metres } of result.spots) console.log(`  (${Math.round(x)}, ${Math.round(z)}) 틈 ${gap.toFixed(1)}m, ${Math.round(metres)}m`);
    for (const note of notes) console.log('  ' + note);
  }
  for (const pair of rides) for (const leg of routes(pair)) {
    const ride = await drive(leg, world, [ox, oz]), metres = leg.points.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - leg.points[i - 1][0], p[1] - leg.points[i - 1][1]) : 0, 0);
    failed ||= ride.failed.length > 0;
    console.log(pair.join(' → '), Math.round(metres) + 'm', ride.failed.length ? '실패: ' + ride.failed.join(', ') : '통과');
    for (const note of ride.notes) console.log('  ' + note);
  }
  process.exit(failed ? 1 : 0);
}
