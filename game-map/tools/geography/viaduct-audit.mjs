// 발행한 고가의 상판과 교각을 센다: 꼬인 사각형, 뒤로 가는 가장자리, 사각형 하나에서 2m 넘게 바뀌는 폭, 차도에 선 교각.
// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node game-map/tools/geography/viaduct-audit.mjs [--list]     (저장소 어디서든)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { areaIndex } from '../../src/mapped/area-index.js';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { withTunnels } from '../../src/mapped/tunnel-mouths.js';
import { sections, withViaducts } from '../../src/mapped/viaducts.js';

const real = new URL('../../src/world-real/', import.meta.url), tiles = new URL('../../public/cities/seoul/tiles/', import.meta.url);
const json = url => JSON.parse(readFileSync(url));
const viaductTiles = () => readdirSync(new URL('viaducts/', real)).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort();

const turnOf = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cross = (a, b, c, d) => turnOf(a, b, c) * turnOf(a, b, d) < 0 && turnOf(c, d, a) * turnOf(c, d, b) < 0;

/** 상판의 모든 사각형. `jump`는 이웃 단면의 폭 차이(m)다. */
export function stripStats() {
  const out = { strips: 0, quads: 0, bowties: [], reversed: [], jumps: [], big: 0, widest: 0 };
  for (const tile of viaductTiles()) for (const strip of json(new URL(`viaducts/${tile}.json`, real)).strips) {
    out.strips++;
    const rows = sections(strip);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i], where = `${tile}/${strip.id}#${i}`;
      out.quads++;
      if (cross(a.l, b.l, b.r, a.r) || cross(b.l, b.r, a.r, a.l)) out.bowties.push(where);
      const ahead = [(b.l[0] + b.r[0] - a.l[0] - a.r[0]) / 2, (b.l[1] + b.r[1] - a.l[1] - a.r[1]) / 2];
      // 단면은 cm로 반올림해 적는다. 그보다 작은 후퇴는 세지 않는다.
      const long = Math.hypot(...ahead) || 1;
      if (['l', 'r'].some(side => ((b[side][0] - a[side][0]) * ahead[0] + (b[side][1] - a[side][1]) * ahead[1]) / long < -.02)) out.reversed.push(where);
      const wide = row => Math.hypot(row.r[0] - row.l[0], row.r[1] - row.l[1]), jump = Math.abs(wide(b) - wide(a));
      if (jump >= 2) out.jumps.push({ where, jump: +jump.toFixed(2) });
      if (jump > 5) out.big++;
      out.widest = Math.max(out.widest, +jump.toFixed(2));
    }
  }
  return out;
}

const away = (x, z, line) => line.slice(1).reduce((least, b, i) => {
  const a = line[i], u = b[0] - a[0], v = b[1] - a[1], long = u * u + v * v, t = long ? Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / long)) : 0;
  return Math.min(least, Math.hypot(x - a[0] - u * t, z - a[1] - v * t));
}, Infinity);

/** 조각과 그 둘레 여덟 조각의 차도를 가운데 조각의 자리로 옮겨 모은다. 문형 기둥은 상판 가운데에서 30m까지 벌어져 이웃 조각의 길에 설 수 있다. `roadsOf(id)`는 그 조각의 길이다. */
export function nearRoads(id, size, roadsOf) {
  const [east, south] = id.split('_').map(Number);
  return [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(z => {
    const roads = (roadsOf((east + x) + '_' + (south + z)) ?? []).filter(road => !roadIsFootpath(road));
    if (!x && !z) return roads;
    const move = line => line.map(point => [point[0] + x * size, point[1] + z * size]);
    return roads.map(road => ({ ...road, ring: move(road.ring), holes: road.holes?.map(move), centerlines: road.centerlines?.map(move) }));
  }));
}

/** 발행한 고가 교각(`bridges.json`의 수정까지 적용)의 기둥 자리. `paved`는 차도 면 안, `running`은 그 가운데 중심선에서 반폭(5.5m까지) 안이다. `pier-spots.mjs`의 같은 이름과 같은 기준이다. */
export function pierStats() {
  const index = json(new URL('index.json', tiles)), bridges = json(new URL('bridges.json', real));
  const paving = json(new URL('tunnel-paving.json', real)), tunnels = json(new URL('tunnel-records.json', real));
  const out = { generated: 0, standing: 0, removed: 0, gates: 0, widestGate: 0, paved: [], running: [] };
  const loaded = new Map();
  /** 조각의 길. 고가와 굴을 적용한 것이고, 목록에 없는 조각은 없다. */
  const roadsOf = id => {
    if (!index.tiles[id]) return undefined;
    if (!loaded.has(id)) {
      const read = name => {
        const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
        return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
      };
      const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(name)]))), viaducts = new URL(`viaducts/${id}.json`, real);
      if (existsSync(viaducts)) withViaducts(data, json(viaducts));
      withTunnels(data, paving[id], tunnels[id]);
      loaded.set(id, data.mobility.roads);
    }
    return loaded.get(id);
  };
  for (const id of viaductTiles()) {
    const made = json(new URL(`viaducts/${id}.json`, real));
    if (!made.piers.length) continue;
    const driven = nearRoads(id, index.grid.size, roadsOf), roads = areaIndex(driven);
    const running = (x, z) => driven.some(road => road.centerlines?.some(line => line.length > 1 && away(x, z, line) < Math.min(road.widthM / 2, 5.5)));
    made.piers.forEach((row, at) => {
      out.generated++;
      const fix = bridges[id]?.piers?.[at];
      if (fix === 0) { out.removed++; return; }
      const [x, z, , turn] = fix ?? row, wide = row[4], single = fix?.[5], gate = fix?.[6];
      out.standing++;
      if (gate) { out.gates++; out.widestGate = Math.max(out.widestGate, gate / 50); }
      const half = gate ? gate / 100 : wide > 2400 && !single ? wide * .0024 : 0, angle = turn * Math.PI / 180;
      const feet = (half ? [-half, half] : [0]).map(u => [x / 100 + Math.cos(angle) * u, z / 100 + Math.sin(angle) * u]);
      const on = feet.filter(foot => roads(...foot));
      if (on.length) out.paved.push(`${id}#${at}`);
      if (on.some(foot => running(...foot))) out.running.push(`${id}#${at}`);
    });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const strips = stripStats(), piers = pierStats();
  console.log(`상판 ${strips.strips}구간, 사각형 ${strips.quads}개: 자기교차 ${strips.bowties.length}, 가장자리 후퇴 ${strips.reversed.length}, 폭 2m 이상 변화 ${strips.jumps.length}(5m 초과 ${strips.big}, 최대 ${strips.widest}m)`);
  console.log(`교각 ${piers.generated}개 중 선 것 ${piers.standing}, 뺀 것 ${piers.removed}, 문형 ${piers.gates}(최대 기둥 간격 ${piers.widestGate.toFixed(1)}m): 차도 면 안 ${piers.paved.length}, 그 가운데 차로 안(중심선에서 반폭, 5.5m까지) ${piers.running.length}`);
  if (process.argv.includes('--list')) console.log(JSON.stringify({ bowties: strips.bowties, reversed: strips.reversed, jumps: strips.jumps, running: piers.running }, null, 1));
}
