// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
// 서울 조각과 건물 모형에서 먼 명소 타워의 윤곽(far-towers.json)을 만든다. 조각이나 아래 모형을 고치면 이 명령을 돌린다.
//   node game-map/tools/build-far-towers.mjs            파일을 새로 쓴다.
//   node game-map/tools/build-far-towers.mjs --check    지금 파일이 조각과 맞는지만 본다. 다르면 1로 끝난다.
// 자리는 조각 가운데에서 잰 m(x 동, z 남)이고 높이는 타워 바닥(base)에서 잰다. 높이와 색은 조각의 모형에서 읽은 표현값이다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { Color } from 'three';
import { applyBuildingSettings } from '../src/mapped/building-settings.js';
import { frameOf } from '../src/mapped/frame.js';
import { groundSampler } from '../src/mapped/spatial.js';
import { boxOf } from '../src/world-real/far-box-file.js';
import { farTones } from '../src/world-real/far-tones.js';
import { plans as l65Plans, veiled, wallKind } from '../src/world-real/factory/models/sky-l65-tower.js';
import { shrink } from '../src/world-real/jongno/facade-kit.js';
import { seoulPlans } from '../src/world-real/seoul-landmarks.js';
import { sceneOf } from './courses/scenes.mjs';

export const towerFile = fileURLToPath(new URL('../src/world-real/far-towers.json', import.meta.url));
const city = fileURLToPath(new URL('../public/cities/seoul/', import.meta.url));
const json = path => {
  const bytes = readFileSync(existsSync(path) ? path : path + '.gz');
  return JSON.parse(bytes[0] === 0x1f ? gunzipSync(bytes) : bytes);
};

/** 설정을 건 조각의 자료. */
function tileData(id) {
  const data = sceneOf(id), current = json(city + 'buildings/current.json');
  applyBuildingSettings(data, json(`${city}buildings/tiles/${id}-${current.tiles[id]}.json`).buildings);
  return data;
}
const modelOf = name => JSON.parse(readFileSync(new URL(`factory/models/json/${name}.json`, import.meta.url))).ops.find(op => op.op === 'module');

const round = value => Math.round(value * 100) / 100;
const colour = hex => new Color(hex).toArray().map(value => +value.toFixed(4));

/** 닫힌 윤곽에서 `within` m 안으로 벗어나는 꼭짓점을 뺀다. 마지막의 겹친 점은 돌려주지 않는다. */
function simplify(ring, within) {
  const open = ring.length > 1 && Math.hypot(ring[0][0] - ring.at(-1)[0], ring[0][1] - ring.at(-1)[1]) < .01 ? ring.slice(0, -1) : ring;
  let far = 0;
  open.forEach(([x, z], i) => { if (Math.hypot(x - open[0][0], z - open[0][1]) > Math.hypot(open[far][0] - open[0][0], open[far][1] - open[0][1])) far = i; });
  const chain = points => {
    const [ax, az] = points[0], [bx, bz] = points.at(-1), length = Math.hypot(bx - ax, bz - az) || 1;
    let most = 0, at = 0;
    for (let i = 1; i < points.length - 1; i++) {
      const away = Math.abs((bx - ax) * (points[i][1] - az) - (bz - az) * (points[i][0] - ax)) / length;
      if (away > most) { most = away; at = i; }
    }
    return most > within ? [...chain(points.slice(0, at + 1)).slice(0, -1), ...chain(points.slice(at))] : [points[0], points.at(-1)];
  };
  return [...chain(open.slice(0, far + 1)).slice(0, -1), ...chain([...open.slice(far), open[0]]).slice(0, -1)];
}

// 도형 하나(solid)는 아래에서 위로 놓은 고리들이다. 고리의 점은 [x, y, z] 이고 이웃한 두 고리가 옆면을 잇는다. `top`, `under` 는 끝을 덮고, `open` 은 고리를 닫지 않는다.
const level = (ring, y) => ring.map(([x, z], i) => [round(x), round(typeof y === 'function' ? y(i) : y), round(z)]);
const solid = (color, levels, more = { top: true }) => ({ color, levels, ...more });
/** 바닥은 6m 아래까지 내린다. 먼 땅은 조각의 땅보다 낮게 선다. */
const deep = -6;
const prism = (color, ring, high, low = deep, more) => solid(color, [level(ring, low), level(ring, high)], more);
const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const ngon = (x, z, radius, sides) => Array.from({ length: sides }, (_, i) => [x + radius * Math.cos(i / sides * Math.PI * 2), z + radius * Math.sin(i / sides * Math.PI * 2)]);
const mast = (color, x, z, [r0, r1], y0, y1, sides = 4) => solid(color, [level(ngon(x, z, r0, sides), y0), level(ngon(x, z, r1, sides), y1)]);
/** 모형의 좌표를 조각의 좌표로 옮기는 함수. */
const placed = ({ at: [ax, , az], turn }) => ring => ring.map(([x, z]) => [ax + x * Math.cos(turn) + z * Math.sin(turn), az - x * Math.sin(turn) + z * Math.cos(turn)]);

function sixtyThree() {
  const at = placed(modelOf('building-63')), gold = colour('#c5a267'), annex = colour('#8f8a7c'), roof = colour('#9b988e');
  const half = y => 12.95 + 6.55 * Math.max(0, 1 - y / 173) ** 2.2;
  const plan = y => at(rect(-28.95, 26.1, -13 - half(y), -13 + half(y)));
  const [mx, mz] = at([[15, -13]])[0];
  return [
    solid(gold, [level(plan(0), deep), ...[0, 20, 45, 75, 110, 173, 249.6].map(y => level(plan(y), y))]),
    prism(roof, at(rect(-15, 13, -21, -5)), 251.2, 249.6),
    mast(colour('#d8d2c4'), mx, mz, [1.3, .13], 251.2, 274),
    prism(annex, at(rect(-70, -37.1, -43.4, 56.6)), 20.36),
    prism(annex, at(rect(-70, -39.7, -90.5, -43.4)), 20.36),
    prism(annex, at(rect(-37.3, -28.95, -28, 3.2)), 17),
  ];
}

function trade(ring, height) {
  const { x, z, u: [ux, uz], long, wide } = frameOf(ring), glass = colour('#8ea6b5'), white = colour('#dadddb');
  const plan = half => [[-half, -wide], [half, -wide], [half, wide], [-half, wide]].map(([a, b]) => [x + ux * a - uz * b, z + uz * a + ux * b]);
  // 양 끝이 세 번 물러난다. 물러나는 자리마다 4.05m 의 경사 덮개가 그 위에 얹힌다.
  const backs = [0, 4.5, 9, 13], steps = [.27, .62, .86];
  const levels = [level(plan(long), deep)];
  steps.forEach((step, i) => levels.push(level(plan(long - backs[i]), height * step), level(plan(long - backs[i + 1]), height * step + 4.05)));
  levels.push(level(plan(long - backs[3]), height));
  return [solid(glass, levels), mast(white, x, z, [.45, .21], 228.2, 242.2)];
}

function jongno(ring) {
  const glass = colour('#60717b'), silver = colour('#8c989f'), crown = shrink(ring, 1.1);
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), west = Math.min(...xs), north = Math.min(...zs), w = Math.max(...xs) - west, d = Math.max(...zs) - north;
  const radius = Math.min(5.2, w * .1, d * .14), soffit = 117.5;
  return [
    prism(glass, simplify(ring, 1), soffit - 14),
    prism(colour('#485e6b'), simplify(crown, 1), 133.5, soffit, { top: true, under: true }),
    ...[[.14, .105], [.875, .895], [.8, .28]].map(([u, v]) => prism(silver, ngon(west + u * w, north + v * d, radius, 6), soffit)),
  ];
}

/** SKY-L65 주거동. `body` 까지 벽이 서고, `veil` 이면 그 위에 바깥 끝이 높은 유리막과 가운데 탑이 선다. */
function l65(name, key, body, veil) {
  const { at: [ax, , az] } = modelOf(name), full = l65Plans[key], local = simplify(full, 1.5), ring = local.map(([x, z]) => [ax + x, az + z]);
  const wall = colour('#d3d6d6'), glass = colour('#2f655b');
  if (!veil) return [prism(wall, ring, body)];
  const rise = i => body + 3 + Math.max(0, Math.hypot(...local[i]) - 9) * .55;
  const cos = Math.cos(.52), sin = Math.sin(.52), core = (w, d) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [ax + u * cos + v * sin + .6, az - u * sin + v * cos + 3]);
  // 줄인 윤곽의 변 하나는 원래 벽 여럿을 잇는다. 길이의 절반 넘게 유리막이 서는 벽이면 그 변에 세우고, 이어진 변은 한 줄로 묶는다.
  const at = local.map(point => full.indexOf(point));
  const stands = local.map((_, i) => {
    let all = 0, glazed = 0;
    for (let k = at[i]; k !== at[(i + 1) % local.length]; k = (k + 1) % full.length) {
      const [a, b] = [full[k], full[(k + 1) % full.length]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      all += length; if (veiled(wallKind(full, k))) glazed += length;
    }
    return glazed > all / 2;
  });
  const runs = [], n = local.length, start = Math.max(0, stands.indexOf(false));
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (!stands[i]) continue;
    if (!stands[(i + n - 1) % n] || !runs.length) runs.push([i]);
    runs.at(-1).push((i + 1) % n);
  }
  return [
    prism(wall, ring, body),
    ...runs.map(run => { const line = run.map(i => ring[i]); return solid(glass, [level(line, body), level(line, i => rise(run[i]))], { open: true }); }),
    solid(colour('#6f7478'), [level(core(8.2, 11), body), level(core(8.2, 11), body + 12), level(core(10.6, 13), body + 14.2)]),
  ];
}

function l65Mall() {
  const at = placed(modelOf('sky-l65-mall')), silver = colour('#cfcdc6'), glass = colour('#6c8eb0');
  // 타워의 지붕은 왼쪽(x 작은 쪽) 180m 에서 오른쪽 168.5m 로 기운다.
  const ring = at(rect(-.7, 60.8, -65, -31.6)), tops = [180, 168.5, 168.5, 180];
  return [
    solid(glass, [level(ring, deep), level(ring, i => tops[i])]),
    prism(silver, at(rect(0, 58, -31.6, 0)), 38.4),
    prism(silver, at(rect(58, 106.5, -55, 0)), 23.5),
  ];
}

export function buildFarTowers() {
  const tiles = new Map(), dataOf = id => tiles.get(id) ?? tiles.set(id, tileData(id)).get(id);
  const record = (tile, id) => {
    const found = dataOf(tile).structures.buildings.find(item => item.id === id + ':0');
    if (!found) throw new Error(`${tile} 조각에 ${id} 가 없습니다.`);
    return found;
  };
  /** 먼 상자의 가운데. 이 점에서 반지름 안에 가운데가 있는 상자를 뺀다. */
  const skip = (item, radius = 2) => { const { x, z } = boxOf(item.ring); return [round(x), round(z), radius]; };
  const gis = number => 'gis_buildings/' + number, ngii = code => 'ngii/B0010000000' + code;
  const tower = (name, tile, base, storey, records, solids, radius) => ({ name, tile, base, storey, skip: records.map(id => skip(record(tile, id), radius)), solids });
  const own = (tile, id, color, high, top) => {
    const item = record(tile, id), ring = simplify(item.ring, 1);
    const { x, z } = boxOf(item.ring);
    return [prism(color, ring, high), ...top ? [mast(colour('#d8dde0'), x, z, [.6, .2], high, top)] : []];
  };
  const ifc = (name, ...numbers) => tower(name, '-18_3', 15, 4.4, numbers.map(gis),
    numbers.flatMap(number => { const item = record('-18_3', gis(number)); return own('-18_3', gis(number), farTones(item).wall.map(value => +value.toFixed(4)), item.heightM); }));
  // 종로타워의 바닥은 모형이 서는 높이(윤곽 아래 가장 낮은 땅)이고 윤곽은 OpenStreetMap 의 것이다.
  const jongnoData = dataOf('-13_-2'), plan = seoulPlans(jongnoData, groundSampler(jongnoData.elevation)).find(item => item.name === '종로타워');
  const trading = record('-6_5', gis('11680000280230'));

  return [
    tower('63빌딩', '-17_4', 15, 4.16, [gis('11560000073990')], sixtyThree()),
    tower('파크원 타워1', '-18_3', 15, 4.4, [gis('11560000245220')], own('-18_3', gis('11560000245220'), colour('#4f6f68'), 324.7, 332)),
    tower('파크원 타워2', '-18_3', 15, 4.4, [gis('11560000245190')], own('-18_3', gis('11560000245190'), colour('#7f98a3'), 258.7, 266)),
    ifc('Three IFC', '11560000335330', '11560000335380'),
    ifc('One IFC', '11560000335350'),
    ifc('Two IFC', '11560000335370'),
    tower('트레이드타워', '-6_5', trading.baseY, 4.2, [gis('11680000280230')], trade(trading.ring, trading.heightM)),
    tower('종로타워', '-13_-2', round(plan.floor * 1000) / 1000, 4.6, [gis('11110000199930')], jongno(plan.rings[0])),
    tower('SKY-L65 A', '-7_-3', record('-7_-3', ngii('SK6WKA')).baseY, 2.85, [ngii('SK6WKA')], l65('sky-l65-a', 'A', 185.25, true)),
    tower('SKY-L65 B', '-7_-3', 15, 2.85, [ngii('SK6WLB')], l65('sky-l65-b', 'B', 201.7, false), 12),
    tower('SKY-L65 C', '-7_-3', 15, 2.85, [ngii('SK6WND')], l65('sky-l65-c', 'A', 173.55, true)),
    tower('SKY-L65 D', '-7_-3', 15, 2.85, [ngii('SK6WRH')], l65('sky-l65-d', 'A', 201.7, false), 12),
    tower('SKY-L65 랜드마크타워', '-7_-3', record('-7_-3', gis('11230000139360')).baseY, 4.2, [gis('11230000139360')], l65Mall()),
  ];
}

export const farTowerText = (towers = buildFarTowers()) => '[\n' + towers.map(tower => JSON.stringify(tower)).join(',\n') + '\n]\n';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = farTowerText();
  if (process.argv.includes('--check')) {
    const same = existsSync(towerFile) && readFileSync(towerFile, 'utf8') === text;
    console.log(same ? '먼 명소 타워의 윤곽이 조각과 같다.' : '먼 명소 타워의 윤곽이 조각과 다르다. node game-map/tools/build-far-towers.mjs 를 돌린다.');
    if (!same) process.exitCode = 1;
  } else {
    writeFileSync(towerFile, text);
    console.log(`타워 ${JSON.parse(text).length}개를 ${towerFile} 에 적었다.`);
  }
}
