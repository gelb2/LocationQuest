// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// node game-map/tools/battle-navigation.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { areaIndex } from '../src/mapped/area-index.js';
import { epsg5186, tileOf } from '../src/mapped/tile-index.js';
import { sections } from '../src/mapped/viaducts.js';
import { walkingNetwork } from '../src/mapped/walking-route.js';
import { roadIsFootpath } from '../src/mapped/road-roles.js';
import { encodeRoads } from '../src/battle/navigation-data.js';
import { river } from '../src/battle/han.js';
import { isLasting } from '../src/battle/strip-shape.js';
import argos from '../src/battle/argos-places.json' with { type: 'json' };

const root = new URL('../public/', import.meta.url);
const read = url => JSON.parse(existsSync(url) ? readFileSync(url) : gunzipSync(readFileSync(new URL(url.href + '.gz'))));

// Official bridge outlines have no centreline. Sample the midpoint of their cross-sections.
function deckLine({ ring }) {
  let dx = 0, dz = 0, best = 0;
  for (let i = 1; i < ring.length; i++) {
    const x = ring[i][0] - ring[i - 1][0], z = ring[i][1] - ring[i - 1][1], length = Math.hypot(x, z);
    if (length > best) { dx = x / length; dz = z / length; best = length; }
  }
  if (!best) return [];
  const sides = ring.map(([x, z]) => [x * dx + z * dz, -x * dz + z * dx]);
  const low = Math.min(...sides.map(p => p[0])), high = Math.max(...sides.map(p => p[0]));
  const line = [], count = Math.max(1, Math.ceil((high - low) / 22));
  for (let i = 0; i <= count; i++) {
    const x = low + .1 + (high - low - .2) * i / count, cuts = [];
    for (let j = 1; j < sides.length; j++) {
      const [a, u] = sides[j - 1], [b, v] = sides[j];
      if ((a < x) !== (b < x)) cuts.push(u + (v - u) * (x - a) / (b - a));
    }
    if (cuts.length < 2) continue;
    const z = (Math.min(...cuts) + Math.max(...cuts)) / 2;
    line.push([x * dx - z * dz, x * dz + z * dx]);
  }
  return line;
}

for (const city of ['gwangju', 'seoul']) {
  const base = city === 'seoul' ? new URL('cities/seoul/', root) : root;
  const index = read(new URL('tiles/index.json', base)), { size, west, north } = index.grid;
  const { lat, lng } = argos.find(place => place.id === 'sinchon_yonsei_univ').coords;
  const [east, up] = epsg5186(lng, lat), sinchonX = east - west, sinchonZ = north - up;
  const nodes = [], links = [], known = new Map(), joined = new Set(), water = [], ends = [];
  const point = (x, z) => {
    const key = x + ',' + z;
    if (!known.has(key)) { known.set(key, nodes.length / 2); nodes.push(x, z); }
    return known.get(key);
  };
  const link = (a, b, kind) => {
    if (a === b) return;
    const key = Math.min(a, b) * 2 ** 24 + Math.max(a, b);
    if (joined.has(key)) return;
    joined.add(key); links.push(a, b, kind);
  };
  for (const [id, entry] of Object.entries(index.tiles)) {
    const layer = name => read(new URL(`tiles/${id}/${name}-${entry.layers[name][0].slice(0, 12)}.json`, base)).data;
    const [col, row] = tileOf(id), ox = (col + .5) * size, oz = (row + .5) * size;
    const { roads, bridges } = layer('mobility'), wet = layer('surface').water;
    const bodies = wet.filter(item => item.role === 'surface' || item.wide || item.role === 'stream');
    const mainRiver = areaIndex(bodies.filter(item => item.sourceId === river)), waterAt = areaIndex(bodies);
    const keep = r => r.widthM >= 9 && !roadIsFootpath(r);
    // 성산로는 신촌 반경 밖에 있다. 반경 안으로 잇는 기존 차도를 함께 쓴다.
    const close = city === 'seoul' && Math.hypot(ox - sinchonX, oz - sinchonZ) < 1500;
    const intoSinchon = road => close && road.widthM >= 6 && !roadIsFootpath(road) &&
      road.centerlines?.some(line => line.some(([x, z]) => Math.hypot(x + ox - sinchonX, z + oz - sinchonZ) < 760));
    const stripsUrl = new URL(`../src/world-real/viaducts/${id}.json`, root);
    const made = city === 'seoul' && existsSync(stripsUrl) ? read(stripsUrl) : null;
    const hidden = new Set(made?.hide.map(id => 'osm/way/' + id));
    const decks = bridges.filter(b => keep(b) && !b.stones && !hidden.has(b.sourceId) && !/(철교|철도|육교)/.test(b.name ?? ''));
    const high = (made?.strips ?? []).filter(s => !s.foot).map(strip => sections(strip));
    const raised = high.flatMap(rows => rows.slice(1).map((b, i) => {
      const a = rows[i];
      return { ring: [a.l, b.l, b.r, a.r, a.l], holes: [] };
    }));
    const deckAt = areaIndex([...decks, ...raised]);
    const lastingAt = areaIndex(decks.filter(isLasting));
    const add = rows => rows.map(({ l, r }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]);
    const lines = decks.map(deck => ({ deck, line: deck.endpoints ?? deckLine(deck) })).filter(({ line }) => line.length > 1);
    const streets = [...roads.filter(r => (keep(r) || intoSinchon(r)) && !hidden.has(r.sourceId)), ...high.map(rows => ({ centerlines: [add(rows)] })), ...lines.map(({ line }) => ({ centerlines: [line] }))];
    const net = walkingNetwork({ roads: streets, bridges: decks });
    const at = net.nodes.map(([x, z]) => point(Math.round(x + ox), Math.round(z + oz)));
    const edgeEnds = new Set(), labels = new Map();
    for (const { deck, line } of lines) for (const [x, z] of [line[0], line.at(-1)]) {
      if (Math.abs(x) > size / 2 - 28 || Math.abs(z) > size / 2 - 28) {
        const a = point(Math.round(x + ox), Math.round(z + oz));
        edgeEnds.add(a);
        labels.set(a, deck.name ?? deck.sourceId);
      }
    }
    for (let a = 0; a < at.length; a++) {
      const [ax, az] = net.nodes[a];
      if (Math.abs(ax) >= size / 2 - 8 || Math.abs(az) >= size / 2 - 8) edgeEnds.add(at[a]);
      for (const [b, length] of net.edges[a]) {
        if (b <= a) continue;
        const [bx, bz] = net.nodes[b], steps = Math.ceil(length / 5);
        let kind = 0;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
          if (deckAt(x, z)) kind = Math.max(kind, lastingAt(x, z) || mainRiver(x, z) ? 3 : 1);
          else if (mainRiver(x, z)) { kind = -1; break; }
          else if (waterAt(x, z) && kind < 3) kind = 2;
        }
        if (kind >= 0) link(at[a], at[b], kind);
      }
    }
    // Connect opposite banks only where the sampled line crosses water once.
    const banks = at.map((a, i) => [a, net.nodes[i]]).filter(([, [x, z]]) =>
      !waterAt(x, z) && [[18, 0], [-18, 0], [0, 18], [0, -18]].some(([dx, dz]) => waterAt(x + dx, z + dz)));
    for (let i = 0; i < banks.length; i++) {
      const [a, [ax, az]] = banks[i];
      let best, least = 160;
      for (let j = i + 1; j < banks.length; j++) {
        const [b, [bx, bz]] = banks[j], length = Math.hypot(bx - ax, bz - az);
        if (length < 12 || length >= least) continue;
        let wet = 0, first = 0, last = 0, valid = true;
        const count = Math.ceil(length / 4);
        for (let k = 1; k < count; k++) {
          const x = ax + (bx - ax) * k / count, z = az + (bz - az) * k / count;
          if (mainRiver(x, z)) { valid = false; break; }
          if (waterAt(x, z)) { wet++; first ||= k; last = k; }
        }
        if (!valid || wet < 3 || last - first + 1 !== wet || first * length / count > 24 || (count - last) * length / count > 24) continue;
        best = b; least = length;
      }
      if (best !== undefined) link(a, best, 2);
    }
    for (const a of edgeEnds) ends.push([a, labels.get(a)]);
    const smallRing = ring => {
      const points = [];
      for (const [x, z] of ring) {
        const px = Math.round(x + ox), pz = Math.round(z + oz);
        if (!points.length || Math.hypot(px - points.at(-2), pz - points.at(-1)) >= 12) points.push(px, pz);
      }
      return points;
    };
    for (const { ring } of bodies) {
      const outline = smallRing(ring);
      if (outline.length >= 6) water.push(outline);
    }
  }
  // Pieces clipped on either side of a tile border do not always share the same centimetre.
  const cells = new Map(), cell = 36, key = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell);
  for (const [a, name] of ends) {
    const x = nodes[a * 2], z = nodes[a * 2 + 1];
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
      for (const [b, other] of cells.get(key(x + u * cell, z + v * cell)) ?? []) {
        if (Math.hypot(x - nodes[b * 2], z - nodes[b * 2 + 1]) <= (name && name === other ? 36 : 3)) link(a, b, name && name === other ? 1 : 0);
      }
    }
    const address = key(x, z);
    if (!cells.has(address)) cells.set(address, []);
    cells.get(address).push([a, name]);
  }
  const out = gzipSync(encodeRoads({ grid: [index.grid.west, index.grid.north], nodes, links, water }), { level: 9 });
  if (city === 'seoul' && out.length > 1_000_000) throw new Error('서울 도로망이 1MB를 넘습니다.');
  mkdirSync(new URL('navigation/', base), { recursive: true });
  writeFileSync(new URL('navigation/roads.bin.gz', base), out);
  console.log(city, nodes.length / 2, links.length / 3, out.length);
}
