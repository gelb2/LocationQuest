// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
// 3D 지도와 같은 960m 땅 조각들을 2D 그림이 읽는 장면 하나로 잇는다. DOM을 부르지 않는다.
import { boxOf } from '../mapped/area-index.js';
import { withBridges } from '../mapped/bridge-grade.js';
import { applyBuildingSettings, markRidges } from '../mapped/building-settings.js';
import { lanePavingOf, withLanePaving } from '../mapped/lane-paving.js';
import { tileManifest, tileScene } from '../mapped/load-tiles.js';
import { withRoadPaving } from '../mapped/road-paving.js';
import { shotsIn } from '../mapped/shots.js';
import { stopSiteSteps } from '../mapped/stop-sites.js';
import { tileName, tileOf } from '../mapped/tile-index.js';
import { withTunnels } from '../mapped/tunnel-mouths.js';
import { withViaducts } from '../mapped/viaducts.js';
import { hanWaterY } from '../mapped/water-level.js';
import { rise } from './projection.js';
import { land, pixelWorld } from './world.js';

/** 그림이 읽어야 하는데 아직 없는 조각들. 받은 뒤 같은 그림을 다시 그린다. */
export class MissingTiles extends Error {
  constructor(ids) {
    super('아직 받지 않은 지도 조각입니다. ' + ids.join(', '));
    this.ids = ids;
  }
}

/** 조각의 자료에 서울의 기록을 3D의 작업 스레드(world-real/plan-worker.js)와 같은 차례로 건다: 고가, 터널, 다리, 포장, 남산 교정, 건물 설정. */
function cityData(index, id, layers, { seoul, records, entries, landmarks }) {
  const data = tileScene(index, id, layers);
  if (!seoul) return data;
  withViaducts(data, records.viaducts);
  withTunnels(data, records.paving, records.tunnels);
  withBridges(data, records.bridges);
  withRoadPaving(data, records.roads);
  withLanePaving(data, lanePavingOf(id));
  landmarks?.prepare(data, index.grid);
  applyBuildingSettings(data, entries);
  if (entries && Object.keys(entries).length) markRidges(data);
  return data;
}

/** 조각 하나를 그릴 수 있게 만드는 일을 나눠 한다. `landmarks`(landmarks.js)를 주면 3D와 같은 모형의 명소와, 다리와 터널 앞에서 오르내리는 땅을 함께 놓는다.
 * `parts(건물들)` 은 전용 모형을 받는 약속이다. 내놓은 약속은 부른 쪽이 기다렸다가 결과를 돌려준다. */
export function* cityTileSteps(index, frame, id, layers, { seoul = false, records = {}, entries, landmarks, parts, streets } = {}) {
  const data = cityData(index, id, layers, { seoul, records, entries, landmarks });
  streets?.(id, data.mobility.roads);
  const shift = frame.middle(id), [dx, dz] = shift, land = landmarks ? yield* landmarks.ground(data, seoul) : undefined;
  const river = (x, z) => frame.level(x + dx, z + dz) ?? data.elevation.waterY, han = seoul ? x => hanWaterY(frame.easting(x + dx)) : river;
  // 이웃 조각의 것이 이 조각으로 넘어온 자리. 모양은 주인 조각의 것만 그린다.
  const links = Object.values(data.edge ?? {}).flat().filter(item => item.ring && item.point).map(item => {
    const [west, north, east, south] = boxOf(item);
    return { box: [west + dx, north + dz, east + dx, south + dz], owner: frame.at(item.point[0] + dx, item.point[1] + dz) };
  });
  const stops = yield* stopSiteSteps(data, seoul);
  const { origin, pitch, cols, rows, heights } = data.elevation, world = pixelWorld(data, { shift, margin: 10, river, han, grade: land, stops });
  if (landmarks) yield* landmarks.stand(world, data, { grid: index.grid, shift, seoul, land, parts });
  // 페이지가 핀과 길의 높이를 재는 격자에도 오르내린 땅을 적는다.
  const seen = Float32Array.from(heights, (y, at) => y + (land?.lift(origin[0] + at % cols * pitch, origin[1] + Math.floor(at / cols) * pitch) ?? 0));
  return { id, data, shift, links, world, elevation: { origin: [origin[0] + dx, origin[1] + dz], pitch, cols, rows, heights: seen } };
}

/** 제 조각 밖 560m에서도 보이는 모형. 탑은 높아서 북쪽 그림에 나오고, 케이블은 길게 뻗는다. */
const farKinds = new Set(['타워', '잠실롯데', '케이블카']), reaches = new WeakMap();
/** 높이 330m의 건물이 제 자리보다 북쪽 그림에 나오는 거리(m). 남쪽 조각을 찾을 때만 더 본다. */
const tallReach = 210;
/** 조각의 모형이 제 조각 밖으로 뻗을 수 있는 거리(m). 한 번 센 조각은 다시 세지 않는다. */
function reachOf(index, id) {
  if (!reaches.has(index)) reaches.set(index, new Map());
  const known = reaches.get(index);
  if (!known.has(id)) known.set(id, shotsIn(tileManifest(index, id)).some(({ kind }) => farKinds.has(kind)) ? 560 : 150);
  return known.get(id);
}

/** 도시 전체의 상자 [서, 북, 동, 남]. 지도를 끌 수 있는 끝이다. */
export function cityBounds(index, frame) {
  const spots = Object.keys(index.tiles).map(id => frame.middle(id)), xs = spots.map(([x]) => x), zs = spots.map(([, z]) => z);
  return [Math.min(...xs) - frame.half, Math.min(...zs) - frame.half, Math.max(...xs) + frame.half, Math.max(...zs) + frame.half];
}

/** 상자에 닿는 조각 자리의 번호. 조각이 없는 자리도 든다. */
export function squares(frame, [west, north, east, south]) {
  const [c0, r0] = tileOf(frame.at(west, north)), [c1, r1] = tileOf(frame.at(east, south)), found = [];
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) found.push(tileName(col, row));
  return found;
}

/** 화면에 보이는 땅의 조각들. 가운데에 가까운 것이 앞이고 `most` 개까지다. `level` 은 화면 가운데 땅의 해발 높이다. */
export function tilesInView(index, frame, { left, top, width, height, metres, level }, most, pad = 160) {
  const down = level * rise, box = [left * metres, top * metres + down, (left + width) * metres, (top + height) * metres + down], x = (box[0] + box[2]) / 2, z = (box[1] + box[3]) / 2;
  const away = id => { const [mx, mz] = frame.middle(id); return Math.hypot(mx - x, mz - z); };
  return squares(frame, [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad]).filter(id => Object.hasOwn(index.tiles, id)).sort((a, b) => away(a) - away(b)).slice(0, most);
}

const grown = ([west, north, east, south], by) => [west - by, north - by, east + by, south + by];

/** 받아 둔 조각들을 `pixelWorld` 와 같은 모양으로 읽는다. 없는 조각을 읽으면 `MissingTiles` 를 던진다. 그림 한 장마다 새로 만든다.
 * `ownerOf(조각)` 은 조각의 자료를 낸 도시다. 도시 하나만 열었으면 주지 않는다. */
export function cityWorld(index, frame, loaded, ownerOf = () => undefined) {
  const used = new Set(), { half } = frame, exists = id => Object.hasOwn(index.tiles, id);
  function hold(ids) {
    const missing = ids.filter(id => !loaded.has(id));
    if (missing.length) throw new MissingTiles(missing);
    return ids.map(id => { used.add(id); return loaded.get(id); });
  }
  let cell;
  /** 점이 든 자리. 화소마다 부르므로 마지막 자리를 기억한다. */
  function cellAt(x, z) {
    if (cell && x >= cell.west && x < cell.east && z >= cell.north && z < cell.south) return cell;
    const id = frame.at(x, z), [mx, mz] = frame.middle(id), box = { id, west: mx - half, north: mz - half, east: mx + half, south: mz + half };
    return cell = { ...box, world: exists(id) ? hold([id])[0].world : undefined };
  }
  /** 도시 밖의 높이. 맞닿은 조각의 가장자리를 그대로 잇는다. 색은 칠하지 않으므로 그림의 줄이 끊기지 않게 하는 데만 쓴다. */
  function beyond(x, z) {
    const [col, row] = tileOf(cell.id);
    let best, least = Infinity;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const id = tileName(col + dc, row + dr);
      if (!exists(id)) continue;
      const [mx, mz] = frame.middle(id), px = Math.max(mx - half, Math.min(mx + half, x)), pz = Math.max(mz - half, Math.min(mz + half, z)), away = Math.hypot(px - x, pz - z);
      if (away < least) [best, least] = [{ id, px, pz }, away];
    }
    return best ? hold([best.id])[0].world.ground(best.px, best.pz) : 0;
  }
  /** 상자에 닿는 조각과, 그 상자로 넘어온 이웃의 것을 가진 조각.
   * 조각의 넘어온 것 목록에는 같은 도시의 것만 있다. 도시가 바뀌는 자리에서는 120m 안의 다른 도시 조각도 읽는다. */
  function around(area) {
    const ids = new Set(squares(frame, area).filter(exists)), cities = new Set([...ids].map(ownerOf));
    for (const id of squares(frame, grown(area, 120))) if (!ids.has(id) && exists(id) && cities.size && !(cities.size === 1 && cities.has(ownerOf(id)))) ids.add(id);
    for (const { links } of hold([...ids])) for (const { box, owner } of links) {
      if (!ids.has(owner) && exists(owner) && box[0] <= area[2] && box[2] >= area[0] && box[1] <= area[3] && box[3] >= area[1]) ids.add(owner);
    }
    return hold([...ids]);
  }
  const all = kind => (area, metres) => around(area).flatMap(({ world }) => world[kind](area, metres)), plan = all('plan');
  return {
    used,
    // 구역이 바뀌어도 숲과 마당 소품을 같은 자리에 놓도록 전국 격자의 공통 기준점을 쓴다.
    placementOrigin: frame.middle('0_0'),
    level: (x, z) => index.tiles[frame.at(x, z)]?.waterY ?? 0,
    ground(x, z) { const { world } = cellAt(x, z); return world ? world.ground(x, z) : beyond(x, z); },
    slope: (x, z) => cellAt(x, z).world?.slope(x, z) ?? 0,
    settled: (x, z) => cellAt(x, z).world?.settled(x, z) ?? 1,
    cover: (x, z) => cellAt(x, z).world?.cover(x, z) ?? land.none,
    plan: area => plan(area).sort((a, b) => a.rank - b.rank),
    /** 명소의 그림. `view` 는 그림의 네모, `area` 는 그 그림에 보이는 땅이다. 모형이 제 조각 밖으로 뻗는 거리만큼 넓혀 찾는다. */
    solids(view, area) {
      const ids = squares(frame, grown(area, 560)).filter(exists).filter(id => {
        const [x, z] = frame.middle(id), out = reachOf(index, id), reach = half + out;
        return area[0] < x + reach && area[2] > x - reach && area[1] < z + reach && area[3] > z - half - Math.max(out, tallReach);
      });
      return hold(ids).flatMap(({ world }) => world.solids(view));
    },
    ...Object.fromEntries(['buildings', 'buildingsAt', 'bridges', 'decks', 'middles', 'markings', 'rails', 'fences', 'trees', 'cars', 'bays', 'spots', 'posts'].map(kind => [kind, all(kind)])),
  };
}
