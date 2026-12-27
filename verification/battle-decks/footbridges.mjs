// 정본: [육교와 보행교](../../design/BATTLE-CANON.md#육교와-보행교)
// node verification/battle-decks/footbridges.mjs [목록.json] [viaducts/all.json] [building-links.json]
// 두 도시의 실제 조각에서 지도와 같은 보정을 마친 뒤 센다. 단위는 m, 경위도는 WGS84다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { city, loadTileScene, sceneToLonLat } from '../../game-map/tools/factory/baseline/data.mjs';
import { underDeck } from '../../game-map/src/battle/deck-gap.js';
import { isLasting, middle } from '../../game-map/src/battle/strip-shape.js';
import { bridgeRails, deckThickness } from '../../game-map/src/mapped/bridge-details.js';
import { withBridges } from '../../game-map/src/mapped/bridge-grade.js';
import { footDepth, footWidth, walksOver } from '../../game-map/src/mapped/footbridges.js';
import { lanePavingOf, withLanePaving } from '../../game-map/src/mapped/lane-paving.js';
import { containsPoint } from '../../game-map/src/mapped/polygon-coverage.js';
import { withRoadPaving } from '../../game-map/src/mapped/road-paving.js';
import { roadIsFootpath } from '../../game-map/src/mapped/road-roles.js';
import { epsg5186 } from '../../game-map/src/mapped/tile-index.js';
import { withTunnels } from '../../game-map/src/mapped/tunnel-mouths.js';
import { deckDepth, sections, withRailDecks, withViaducts } from '../../game-map/src/mapped/viaducts.js';
import { groundsUnderCoverSteps } from '../../game-map/src/world-real/road-covers.js';
import { drain } from '../../game-map/src/world-real/steps.js';

const source = name => new URL('../../game-map/src/world-real/' + name + '.json', import.meta.url);
const read = name => existsSync(source(name)) ? JSON.parse(readFileSync(source(name))) : undefined;
const decks = read('bridges'), roads = read('deck-roads'), tunnels = read('tunnel-records'), paving = read('tunnel-paving'), surface = read('road-paving');
const round = n => Math.round(n * 100) / 100;
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const length = path => path.slice(1).reduce((s, q, i) => s + distance(path[i], q), 0);

export function scene(c, id) {
  const data = loadTileScene(c, id), seoul = c.id === 'seoul';
  if (seoul) {
    withViaducts(data, withRailDecks(read('viaducts/' + id), read('rail-decks/' + id)));
    data.tunnels = true;
    withTunnels(data, paving[id], tunnels[id]);
    withLanePaving(data, lanePavingOf(id));
    withBridges(data, { ...decks[id], roads: roads[id] });
    withRoadPaving(data, surface[id]);
  }
  return { data, ...drain(groundsUnderCoverSteps({}, data, seoul)) };
}

// 급한 굽이에서 끝점 사이의 곧은 거리와 실제 길이는 다르다. 중심선은 꺾은선 길이로 잰다.
function sample(path, heights, roadAt, depth) {
  const total = length(path);
  let walked = 0, center, low = Infinity, high = -Infinity, lowSection = false;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], d = distance(a, b), count = Math.ceil(d);
    if (!d) continue;
    const at = t => a.map((p, axis) => p + t * (b[axis] - p));
    if (!center && walked + d >= total / 2) center = at((total / 2 - walked) / d);
    for (let k = 0; k <= count; k++) {
      const t = k / count, top = heights[i - 1] + t * (heights[i] - heights[i - 1]);
      const y = top - roadAt(...at(t));
      if (y > underDeck && y - depth < 8.9) lowSection = true;
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    walked += d;
  }
  return { center: center ?? path[0], lowSection, lengthM: round(total), aboveRoadM: [round(low), round(high)], clearanceM: [round(low - depth), round(high - depth)] };
}

/** 교량 면에 두 끝이 없으면 실제 상판 중 긴 축을 잰다. */
function deckLine(deck, water) {
  if (deck.endpoints?.length === 2 && distance(...deck.endpoints)) return deck.endpoints;
  // 닫힌 산책길은 첫 점과 끝 점이 같다. 안팎 고리의 중간선을 따라 잰다.
  if (deck.holes?.length === 1 && deck.endpoints?.length) {
    const hole = deck.holes[0];
    return deck.ring.map(p => {
      const q = hole.reduce((a, b) => distance(a, p) < distance(b, p) ? a : b);
      return p.map((v, i) => (v + q[i]) / 2);
    });
  }
  const rail = bridgeRails(deck, water).sort((a, b) => distance(b.start, b.end) - distance(a.start, a.end))[0];
  const [x, z] = deck.point;
  const [a, b] = rail ? [rail.start, rail.end] : [deck.ring[0], deck.ring[1]];
  const d = distance(a, b) || 1, ux = (b[0] - a[0]) / d, uz = (b[1] - a[1]) / d;
  const along = deck.ring.map(p => (p[0] - x) * ux + (p[1] - z) * uz);
  return [Math.min(...along), Math.max(...along)].map(s => [x + ux * s, z + uz * s]);
}

function location(c, tile, center) {
  const [lon, lat] = sceneToLonLat(c, tile, center);
  return { tile, x: round(center[0]), z: round(center[1]), lat: +lat.toFixed(7), lon: +lon.toFixed(7) };
}

// 서울역 부근처럼 선 대신 면으로 적힌 통로도 원자료의 점을 같은 조각 격자에 놓는다.
function sourcePosition(c, at) {
  if (!at) return;
  const [east, northing] = epsg5186(at.lon, at.lat), { west, north, size } = c.index.grid;
  const col = (east - west) / size, row = (north - northing) / size, a = Math.floor(col), b = Math.floor(row);
  return { tile: a + '_' + b, x: round((col - a - .5) * size), z: round((row - b - .5) * size), lat: at.lat, lon: at.lon };
}

export function inventory(c, ledger = [], inspect, originals = {}) {
  const rows = [], named = [], links = [], twins = [], titles = new Map(), traced = new Map();
  const covered = new Map(ledger.filter(r => r.why?.includes('건물과 건물')).map(r => ['osm/way/' + r.id, r]));
  for (const record of ledger) if (record.source === 'OpenStreetMap' && record.name) titles.set('osm/way/' + record.id, record.name);
  for (const tile of Object.keys(c.index.tiles)) {
    const { data, roadAt, terrainAt } = scene(c, tile), local = [];
    const { mobility, street, surface, viaducts } = data;
    for (const road of mobility.roads) {
      if (!roadIsFootpath(road)) continue;
      if (road.name) titles.set(road.sourceId, road.name);
      const match = covered.get(road.sourceId);
      if (match) {
        const pos = road.point ?? road.centerlines?.[0]?.[0] ?? road.ring[0];
        const prev = traced.get(road.sourceId);
        if (!prev || prev.lengthM < length(road.centerlines?.[0] ?? [])) traced.set(road.sourceId, { ...location(c, tile, pos), widthM: road.widthM, lengthM: length(road.centerlines?.[0] ?? []) });
      }
    }
    function add(item, layer, path, heights, widthM, depth, included = true) {
      const { center, ...size } = sample(path, heights, roadAt, depth);
      const above = layer === 'street.footbridges', protectedDeck = isLasting(item);
      const at = layer === 'mobility.bridges' ? item.point : center;
      const onRoad = [...new Set(mobility.roads.filter(r => !roadIsFootpath(r) && containsPoint(r, at)).map(r => r.name || r.sourceId))];
      const row = { id: item.id, sourceId: item.sourceId ?? item.id, layer, role: above ? 'footbridge' : item.role ?? (item.foot ? 'foot' : item.kind), name: item.name ?? null,
        ...location(c, tile, at), ...size, widthM: round(widthM), deckY: [round(Math.min(...heights)), round(Math.max(...heights))],
        onRoad, protectedDeck, before: { blocksDeck: false, breakable: !above && !protectedDeck },
        after: { blocksLowDeck: included && !protectedDeck, breakable: !protectedDeck } };
      if (item.from !== undefined) row.fromM = item.from;
      if (item.lengthM) row.recordedLengthM = item.lengthM;
      (included ? rows : named).push(row);
      local.push(row);
    }
    for (const b of street.footbridges ?? []) add(b, 'street.footbridges', b.path, b.path.map(() => b.deckY), b.wideM ?? footWidth, footDepth);
    for (const b of viaducts?.strips ?? []) {
      if (!walksOver(b, tile) && !/육교/.test(b.name)) continue;
      const strip = sections(b);
      add(b, 'viaducts.strips', strip.map(middle), strip.map(q => q.y), distance(strip[0].l, strip[0].r), deckDepth[b.kind], walksOver(b, tile));
    }
    const previous = [];
    for (const b of mobility.bridges) {
      if (b.stones || !(b.ring?.length > 3)) continue;
      const duplicate = previous.find(d => distance(b.point, d.point) < 2 && Math.abs(b.widthM - d.widthM) < 1);
      if (duplicate) {
        if (walksOver(b, tile) || walksOver(duplicate, tile)) twins.push({ tile, id: b.id, as: duplicate.id });
        continue;
      }
      previous.push(b);
      if (!walksOver(b, tile) && !/육교/.test(b.name)) continue;
      const path = deckLine(b, surface.water);
      add(b, 'mobility.bridges', path, path.map(() => b.deckY), b.widthM, deckThickness, walksOver(b, tile));
    }
    inspect?.(tile, data, terrainAt, roadAt, local);
  }
  for (const row of rows) row.name ??= titles.get(row.sourceId) ?? null;
  for (const [id, item] of covered) {
    const found = rows.find(r => r.sourceId === id);
    const point = traced.get(id) ?? sourcePosition(c, originals[item.id]);
    links.push({ id, name: item.name, ...point, widthM: point?.widthM ?? null, lengthM: item.lengthM, layer: found?.layer ?? null,
      deckY: found?.deckY ?? null, before: found?.before ?? { blocksDeck: false, breakable: false }, reason: item.why });
  }
  const count = (list, key) => Object.fromEntries(Object.entries(Object.groupBy(list, key)).map(([k, v]) => [k, v.length]));
  return { city: c.id, tiles: Object.keys(c.index.tiles).length, spans: rows.length, uniqueIds: new Set(rows.map(r => r.sourceId)).size,
    layers: count(rows, r => r.layer), protected: rows.filter(r => r.protectedDeck).length, rows, twins, named, links };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, survey, originals] = process.argv;
  const { contacts } = await import('./footbridge-contacts.mjs');
  const inspect = await contacts();
  const result = [inventory(city('seoul'), survey ? JSON.parse(readFileSync(survey)).ledger : [], inspect, originals ? JSON.parse(readFileSync(originals)) : {}), inventory(city('gwangju'), [], inspect)];
  if (file) writeFileSync(file, JSON.stringify(result, null, 1));
  for (const { city, tiles, spans, uniqueIds, layers, protected: kept, twins, named, links } of result)
    console.log(city, '조각', tiles, '보행 상판', spans, '원번호', uniqueIds, layers, '한강 보호', kept, '겹침', twins.length, '이름에 육교가 있는 기타 다리', named.length, '건물 연결로 대조', links.length);
}
