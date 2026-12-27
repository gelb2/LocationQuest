// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import { areaIndex, boxIndex, boxOf } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';
import { drain } from '../world-real/steps.js';

export const deckDepth = { viaduct: 1.8, bridge: .82 };

/** A strip's cross-sections in metres: both edges, the level of the deck and what each edge meets
 * (0 open air, 1 another deck it parts from or joins, 2 the shared middle line with its barrier, 3 the same line, whose barrier the other deck brings). */
export const sections = strip => strip.p.map(([lx, lz, rx, rz, y, edge]) => ({ l: [lx / 100, lz / 100], r: [rx / 100, rz / 100], y: y / 100, left: edge >> 2, right: edge & 3 }));

/** The level of the underside of the lowest deck over a point, or undefined in the open. */
export function undersides(made) {
  const decks = (made?.strips ?? []).flatMap(strip => {
    const rows = sections(strip), depth = deckDepth[strip.kind];
    return rows.slice(1).map((b, index) => {
      const a = rows[index];
      return { ring: [a.l, b.l, b.r, a.r, a.l], holes: [], under: Math.min(a.y, b.y) - depth };
    });
  });
  if (!decks.length) return () => undefined;
  const at = areaIndex(decks);
  return (x, z) => at(x, z)?.under;
}

/** 고가 선로(tools/geography/rail_decks.py)를 도로 고가의 목록 뒤에 잇는다. 도로 고가의 순서 번호를 쓰는 기록(bridges.json)은 그대로 맞는다. */
export function withRailDecks(made, rail) {
  if (!rail) return made;
  const { hide = [], strips = [], piers = [], footbridges = [] } = made ?? {};
  return { v: 1, tile: rail.tile, ...made, hide, footbridges, drop: rail.drop, tracks: rail.tracks, platforms: rail.platforms, strips: [...strips, ...rail.strips], beyond: rail.beyond, piers: [...piers, ...rail.piers], railPiers: rail.piers.length };
}

/** 고가 선로의 상판 윗면. 상판 밖 `margin` 미터까지는 그 상판의 높이로 본다. 없으면 undefined다. `beyond` 는 이웃 조각이 그리는 가장자리의 상판이다. */
export function railDeckAt(made, margin = 1.5) {
  const parts = [...made?.strips ?? [], ...made?.beyond ?? []].filter(strip => strip.rail).flatMap(strip => {
    const rows = sections(strip);
    return rows.slice(1).map((b, index) => {
      const a = rows[index], mid = ({ l, r }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2], [ax, az] = mid(a), [bx, bz] = mid(b), xs = [a.l[0], a.r[0], b.l[0], b.r[0]], zs = [a.l[1], a.r[1], b.l[1], b.r[1]];
      const half = row => Math.hypot(row.l[0] - row.r[0], row.l[1] - row.r[1]) / 2;
      return [Math.min(...xs) - margin, Math.min(...zs) - margin, Math.max(...xs) + margin, Math.max(...zs) + margin, { ax, az, dx: bx - ax, dz: bz - az, long: (bx - ax) ** 2 + (bz - az) ** 2, y: a.y, rise: b.y - a.y, from: half(a), more: half(b) - half(a) }];
    });
  });
  const none = () => undefined;
  if (!parts.length) return Object.assign(none, { along: none, any: false });
  const near = boxIndex(parts);
  let under;
  const at = (x, z) => {
    let found, least = margin;
    under = undefined;
    for (const [w, n, e, s, p] of near(x, z)) {
      if (x < w || x > e || z < n || z > s) continue;
      const t = p.long ? Math.max(0, Math.min(1, ((x - p.ax) * p.dx + (z - p.az) * p.dz) / p.long)) : 0, out = Math.hypot(x - p.ax - p.dx * t, z - p.az - p.dz * t) - p.from - p.more * t;
      if (out < least) { least = Math.max(out, 0); found = p.y + p.rise * t; under = p; if (out <= 0) break; }
    }
    return found;
  };
  /** 그 자리의 상판이 뻗은 방향. 없으면 undefined다. */
  const along = (x, z) => { at(x, z); const long = under && Math.sqrt(under.long); return long ? [under.dx / long, under.dz / long] : undefined; };
  return Object.assign(at, { along, any: true });
}

/** 고가 선로 밑의 역사는 상판 밑면까지만 선다. 건물 자료의 높이는 승강장 지붕까지 잰 값이다. */
function lowerStations(buildings, rail) {
  const under = undersides({ strips: rail }), decks = rail.map(strip => ({ ring: sections(strip).flatMap(({ l, r }) => [l, r]) })).filter(({ ring }) => ring.length).map(deck => boxOf(deck));
  for (const item of buildings) {
    if (!item.ring) continue;
    const [west, north, east, south] = boxOf(item), wide = east - west, deep = south - north;
    // 상판에 닿지 않는 건물 수백 채는 상자만 보고 지난다.
    if (!decks.some(box => west <= box[2] && east >= box[0] && north <= box[3] && south >= box[1])) continue;
    if (under(west + wide / 2, north + deep / 2) === undefined && item.ring.every(([x, z]) => under(x, z) === undefined)) continue;
    let inside = 0, below = 0, low = Infinity;
    for (let i = .5; i < 8; i++) for (let k = .5; k < 8; k++) {
      const x = west + wide * i / 8, z = north + deep * k / 8;
      if (!containsPoint({ ring: item.ring, holes: item.holes ?? [] }, [x, z])) continue;
      inside++;
      const y = under(x, z);
      if (y !== undefined) { below++; low = Math.min(low, y); }
    }
    if (below * 2 < inside || !below || item.baseY + item.heightM <= low - .1 || low - .1 - item.baseY < 2.4) continue;
    item.heightM = low - .1 - item.baseY;
    item.underDeck = true;
  }
}

const onGround = made => { const gone = new Set(made.hide.map(id => 'osm/way/' + id)), drop = new Set(made.drop); return item => !gone.has(item.sourceId) && !drop.has(item.sourceId ?? item.id); };

/** The roads a tile keeps on the ground: a way its viaducts carry is gone, and `trim` leaves only the rest of a way that one carries in part. */
export const groundRoads = (roads, made) => !made ? roads : roads.filter(onGround(made)).flatMap(road => made.trim?.[road.id]?.map(rest => ({ ...road, ...rest })) ?? [road]);

/** Puts a tile's viaducts in its data: the roads they carry are no longer streets of the ground, nor the flat slabs that stood for some of them,
 * and no lamp, pole or street tree grows through a deck. The page and the worker both use it. */
export const withViaducts = (...args) => drain(viaductRecordSteps(...args));

export function* viaductRecordSteps(data, made) {
  if (!made) return data;
  const under = undersides(made), stays = onGround(made), rail = made.strips.filter(strip => strip.rail), fits = high => ({ point, baseY, heightM }) => { const deck = under(...point); return deck === undefined || deck > baseY + (heightM ?? high) + .4; };
  data.viaducts = made;
  data.mobility.roads = groundRoads(data.mobility.roads, made);
  data.mobility.bridges = data.mobility.bridges.filter(stays);
  if (data.edge?.bridges) data.edge.bridges = data.edge.bridges.filter(stays);
  yield;
  data.street.lamps = data.street.lamps.filter(fits(8));
  data.street.signals = data.street.signals.filter(fits(8));
  yield;
  data.vegetation.trees = data.vegetation.trees.filter(fits(9));
  // `noFoot`은 거리 층에 있지만 원자료로 확인되지 않아 세우지 않는 육교의 번호다(tools/geography/invented-bridges.json).
  const invented = new Set(made.noFoot);
  data.street.footbridges = [...(data.street.footbridges ?? []).filter(item => !invented.has(item.id)), ...made.footbridges];
  yield;
  if (rail.length) lowerStations(data.structures.buildings, rail);
  return data;
}
