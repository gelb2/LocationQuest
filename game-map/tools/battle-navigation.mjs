// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// node game-map/tools/battle-navigation.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { areaIndex } from '../src/mapped/area-index.js';
import { epsg5186, tileOf } from '../src/mapped/tile-index.js';
import { groundRoads, sections, withViaducts } from '../src/mapped/viaducts.js';
import { walkingNetwork } from '../src/mapped/walking-route.js';
import { floorJoins, land, lineFloors, tileFloors } from '../src/mapped/way-floors.js';
import { edgeDistance, withBridges } from '../src/mapped/bridge-grade.js';
import { lanePavingOf, withLanePaving } from '../src/mapped/lane-paving.js';
import { tileLayers, tileScene } from '../src/mapped/load-tiles.js';
import { withTunnels } from '../src/mapped/tunnel-mouths.js';
import { tileGrounds } from '../src/world-real/tile-grounds.js';
import bridgeRows from '../src/world-real/bridges.json' with { type: 'json' };
import tunnelPaving from '../src/world-real/tunnel-paving.json' with { type: 'json' };
import tunnelRecords from '../src/world-real/tunnel-records.json' with { type: 'json' };
import { containsPoint } from '../src/mapped/polygon-coverage.js';
import { roadIsFootpath } from '../src/mapped/road-roles.js';
import { encodeRoads } from '../src/battle/navigation-data.js';
import { besideTower } from '../src/world-real/han-bridges.js';
import { deckLine, looseEnds, mergeOnDeck, sideForks, twinForks } from './deck-line.mjs';
import { leadOff, partFloors } from './lead-off.mjs';
import { lowRails } from './low-rails.mjs';
import { withoutLowLinks } from './low-links.mjs';
import { underDeck } from '../src/battle/deck-gap.js';
import { river } from '../src/battle/han.js';
import { isLasting } from '../src/battle/strip-shape.js';
import argos from '../src/battle/argos-places.json' with { type: 'json' };

const root = new URL('../public/', import.meta.url);
/** 폭은 9m가 안 되지만 큰길이 막힌 자리를 잇는 차도. 성수역 둘레의 아차산로는 2호선 고가 밑의 틈이 전차보다 낮아 성수일로6길로 잇는다. 한남대교는 한남오거리의 옆길 세 줄로 오른다. 반경으로 고르면 건물 사이가 2m인 길까지 들어온다. */
const narrow = new Set(['osm/way/382458587', 'osm/way/1066887070', 'osm/way/911205072', 'osm/way/634546872']);
/** 서강대교(10.1m) 위를 강변북로 고가와 그 연결로(13~18m)가 지난다. 실제로는 서강대교가 위다. 상판을 제 높이로 올릴 때까지 전차가 고가를 뚫는 이음을 뺀다. */
const flipped = { tiles: ['-18_1', '-17_1', '-18_2', '-17_2', '-18_3'], deck: 'bridges/471', over: new Set(['261477947', '338588828']) };
const read = url => JSON.parse(existsSync(url) ? readFileSync(url) : gunzipSync(readFileSync(new URL(url.href + '.gz'))));

for (const city of ['gwangju', 'seoul']) {
  const base = city === 'seoul' ? new URL('cities/seoul/', root) : root;
  const index = read(new URL('tiles/index.json', base)), { size, west, north } = index.grid;
  const { lat, lng } = argos.find(place => place.id === 'sinchon_yonsei_univ').coords;
  const [east, up] = epsg5186(lng, lat), sinchonX = east - west, sinchonZ = north - up;
  const nodes = [], links = [], known = new Map(), joined = new Set(), water = [], ends = [], over = [], heights = new Map();
  // 상판과 그 밑의 길은 같은 자리에서도 길목이 다르다.
  const point = (x, z, floor = land) => {
    const key = x + ',' + z + (floor === land ? '' : ',' + floor.toFixed(1));
    if (!known.has(key)) { known.set(key, nodes.length / 2); nodes.push(x, z); }
    return known.get(key);
  };
  const link = (a, b, kind) => {
    if (a === b) return;
    const key = Math.min(a, b) * 2 ** 24 + Math.max(a, b);
    if (joined.has(key)) return;
    joined.add(key); links.push(a, b, kind);
  };
  /** 게임이 여는 것과 같게 고가, 터널, 다리의 차례로 정리한 조각. */
  const sceneOf = id => {
    const { layers } = index.tiles[id], url = new URL(`../src/world-real/viaducts/${id}.json`, root);
    const scene = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(new URL(`tiles/${id}/${name}-${layers[name][0].slice(0, 12)}.json`, base))])));
    if (city !== 'seoul') return scene;
    if (existsSync(url)) withViaducts(scene, read(url));
    withTunnels(scene, tunnelPaving[id], tunnelRecords[id]); withLanePaving(scene, lanePavingOf(id)); withBridges(scene, bridgeRows[id] ?? {});
    return scene;
  };
  /** 조각의 상판과 고가. 이웃 조각의 좌표로 옮겨 쓴다. 상판은 경계를 429m까지 넘고, 길도 경계 밖의 이웃 상판과 땅까지 적혀 있다. */
  const tops = new Map(), topsOf = (id, dx, dz) => {
    if (!index.tiles[id]) return { bridges: [], strips: [] };
    if (!tops.has(id)) { const { mobility, viaducts } = sceneOf(id); tops.set(id, { bridges: mobility.bridges.map(({ id, ring, holes, deckY }) => ({ id, ring, holes, deckY })), strips: (viaducts?.strips ?? []).filter(({ rail }) => !rail).map(({ id, p, foot }) => ({ id, p, foot })) }); }
    const { bridges, strips } = tops.get(id), move = ring => ring.map(([x, z]) => [x + dx, z + dz]);
    return {
      bridges: bridges.map(deck => ({ ...deck, ring: move(deck.ring), holes: (deck.holes ?? []).map(move) })),
      strips: strips.map(strip => ({ ...strip, p: strip.p.map(([lx, lz, rx, rz, ...rest]) => [lx + dx * 100, lz + dz * 100, rx + dx * 100, rz + dz * 100, ...rest]) })),
    };
  };
  const soils = new Map(), soilOf = id => {
    if (!index.tiles[id]) return () => NaN;
    const found = soils.get(id) ?? tileGrounds(sceneOf(id)).roadAt;
    soils.delete(id); soils.set(id, found);
    if (soils.size > 24) soils.delete(soils.keys().next().value);
    return found;
  };
  // 고가 선로는 조각 경계를 넘어 뻗으므로 도시 전체를 한 번에 읽는다. 선로로 바꾼 다리 면(drop)은 찻길이 아니다.
  const railUrl = id => new URL(`../src/world-real/rail-decks/${id}.json`, root), rails = city === 'seoul' ? Object.fromEntries(Object.keys(index.tiles).filter(id => existsSync(railUrl(id))).map(id => [id, read(railUrl(id))])) : {};
  const underLow = lowRails(Object.entries(rails).flatMap(([id, { strips }]) => {
    const [dx, dz] = tileOf(id).map(at => (at + .5) * size * 100);
    return strips.map(strip => ({ ...strip, p: strip.p.map(([lx, lz, rx, rz, ...rest]) => [lx + dx, lz + dz, rx + dx, rz + dz, ...rest]) }));
  }));
  const flippedDecks = [], flippedOver = [];
  if (city === 'seoul') for (const id of flipped.tiles) {
    const [dx, dz] = tileOf(id).map(at => (at + .5) * size), scene = sceneOf(id);
    flippedDecks.push(...scene.mobility.bridges.filter(it => it.id.split(':')[0] === flipped.deck).map(it => ({ y: it.deckY, ring: it.ring.map(([x, z]) => [x + dx, z + dz]), holes: [] })));
    flippedOver.push(...(scene.viaducts?.strips ?? []).filter(it => flipped.over.has(String(it.id))).map(it => ({ ...it, p: it.p.map(([lx, lz, rx, rz, ...rest]) => [lx + dx * 100, lz + dz * 100, rx + dx * 100, rz + dz * 100, ...rest]) })));
  }
  const underFlipped = lowRails(flippedOver);
  /** 다른 상판을 밟고 있으면 높이를 비워 틈을 재지 않게 한다. */
  const blocked = (p, q, footAt) => underLow(p, q, footAt) || underFlipped(p, q, (x, z, t) => { const y = footAt(x, z, t); return flippedDecks.some(deck => Math.abs(deck.y - y) < 1 && containsPoint(deck, [x, z])) ? y : NaN; });
  let low = 0;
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
    const scene = sceneOf(id), overhead = [-1, 0, 1].flatMap(u => [-1, 0, 1].map(v => u || v ? topsOf(`${col + u}_${row + v}`, u * size, v * size) : { bridges: scene.mobility.bridges, strips: (scene.viaducts?.strips ?? []).filter(({ rail }) => !rail) }));
    const soilAt = (x, z) => { const u = Math.floor(x / size + .5), v = Math.floor(z / size + .5); return soilOf(`${col + u}_${row + v}`)(x - u * size, z - v * size); };
    const around = { mobility: { bridges: overhead.flatMap(it => it.bridges) }, viaducts: { strips: overhead.flatMap(it => it.strips) } };
    const levels = tileFloors(around, soilAt), floorsAt = tileFloors(around, soilAt, 0), heightOf = (x, z, floor) => floor ?? levels(x, z).at(-1).y;
    const hidden = new Set(made?.hide.map(id => 'osm/way/' + id)), dropped = new Set(rails[id]?.drop);
    const decks = bridges.filter(b => keep(b) && !b.stones && !hidden.has(b.sourceId) && !dropped.has(b.sourceId ?? b.id) && !/(철교|철도|육교)/.test(b.name ?? ''));
    const high = (scene.viaducts?.strips ?? []).filter(s => !s.foot && !s.rail).map(strip => sections(strip));
    const raised = high.flatMap(rows => rows.slice(1).map((b, i) => {
      const a = rows[i];
      return { ring: [a.l, b.l, b.r, a.r, a.l], holes: [] };
    }));
    const deckAt = areaIndex([...decks, ...raised]), houseAt = areaIndex((scene.structures?.buildings ?? []).filter(b => b.ring));
    const lastingAt = areaIndex(decks.filter(isLasting));
    const add = rows => rows.map(({ l, r, y }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, y]);
    // 상판의 끝점은 상판 가장자리에 있다. 정리한 상판의 높이를 함께 적어 밑의 땅으로 잡히지 않게 한다.
    const topOf = new Map(scene.mobility.bridges.map(({ id, deckY }) => [id, deckY])), onDeck = deck => line => line.filter((point, i) => i && i < line.length - 1 || containsPoint(deck, point) || edgeDistance(deck, ...point) < 2).map(([x, z]) => topOf.has(deck.id) ? [x, z, topOf.get(deck.id)] : [x, z]);
    // 이음 상판의 두 끝. 이웃 조각의 이음도 본다.
    const linked = around.viaducts.strips.filter(({ id }) => String(id).startsWith('link/')).flatMap(strip => { const rows = sections(strip); return [rows[0], rows.at(-1)].map(({ l, r }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]); });
    const joins = deck => point => linked.some(end => Math.hypot(end[0] - point[0], end[1] - point[1]) < deck.widthM);
    const lines = decks.map(deck => ({ deck, line: onDeck(deck)(deck.endpoints ?? besideTower(deck.id, deckLine(deck, joins(deck)))) })).filter(({ line }) => line.length > 1);
    const forks = twinForks(lines, (scene.viaducts?.strips ?? []).filter(({ id }) => String(id).startsWith('link/')).map(strip => add(sections(strip))));
    // 한강 둔치에서 되살린 길(han_banks.py의 ~bank)은 그리기만 한다. 넣으면 물가에서 끊긴 길 끝을 잇던 자리가 사라져 강남→이태원이 454m 돈다.
    const streets = [...groundRoads(roads, made).filter(r => (keep(r) || narrow.has(r.sourceId) || intoSinchon(r)) && !r.id.includes('~bank:')), ...high.map(rows => ({ centerlines: [add(rows)] }))];
    // 땅의 길로 적힌 차도도 상판 위에서 끝난다. 그 끝이 상판 위인지 밑인지는 선이 지나온 바닥으로 정한다.
    const topAtEnd = (line, at) => line[at][2] ?? (deckAt(line[at][0], line[at][1]) ? lineFloors(line, levels).floors[at] : undefined) ?? NaN;
    // 두 점의 상판을 따라 곧게 갈 때 바닥이 4m 넘게 비면 잇지 않는다.
    const standing = ([x, z, y]) => levels(x, z).filter(it => Math.abs(it.y - y) < 1).map(({ floor }) => floor), paved = (a, b) => floorJoins(levels, a, b, standing(a), standing(b));
    const merges = sideForks(lines, looseEnds(streets.flatMap(({ centerlines }) => centerlines ?? []), topAtEnd), paved);
    streets.push(...lines.map(({ line }) => ({ centerlines: [line] })), ...forks.map(line => ({ centerlines: [line] })));
    const net = walkingNetwork({ roads: streets, bridges: decks.map(deck => deck.endpoints ? { ...deck, endpoints: onDeck(deck)(deck.endpoints) } : deck), levels });
    for (const { line } of lines) for (const tip of [line[0], line.at(-1)]) leadOff(net, tip, levels, (x, z) => waterAt(x, z) || houseAt(x, z));
    // 합류하는 길을 처음부터 넣으면 길 잇기가 틈을 덜 메워 양화대교 남쪽 끝이 끊긴다. 다 이은 뒤에 더한다.
    mergeOnDeck(net, merges);
    partFloors(net, floorsAt, underDeck);
    const at = net.nodes.map(([x, z], i) => point(Math.round(x + ox), Math.round(z + oz), net.floors[i][0]));
    at.forEach((a, i) => heights.set(a, [...heights.get(a) ?? [], ...net.floors[i].map(floor => heightOf(...net.nodes[i], floor))]));
    const edgeEnds = new Set(), labels = new Map();
    for (const { deck, line } of lines) for (const [x, z] of [line[0], line.at(-1)]) {
      if (Math.abs(x) > size / 2 || Math.abs(z) > size / 2) over.push([x + ox, z + oz, topOf.get(deck.id) ?? NaN]);
      if (Math.abs(x) > size / 2 - 28 || Math.abs(z) > size / 2 - 28) {
        const near = net.nodes.reduce((best, node, i) => Math.hypot(node[0] - x, node[1] - z) < .2 && (best === undefined || net.floors[i][0] !== land) ? i : best, undefined);
        if (near === undefined) continue;
        const a = at[near];
        edgeEnds.add(a);
        labels.set(a, deck.name ?? deck.sourceId);
        // 조각 경계 위의 점은 상판 안으로 잡히지 않는다. 상판의 높이를 그대로 적는다.
        if (topOf.has(deck.id)) heights.get(a).push(topOf.get(deck.id));
      }
    }
    /** 두 길목 사이에서 전차가 밟는 높이. 두 끝이 땅이면 땅이고, 아니면 두 끝을 이은 높이에 가장 가까운 바닥이다. */
    const footOf = (a, b) => {
      const soil = net.floors[a].every(floor => floor === land) && net.floors[b].every(floor => floor === land), from = heightOf(...net.nodes[a], net.floors[a][0]), to = heightOf(...net.nodes[b], net.floors[b][0]);
      return (x, z, t) => {
        const list = floorsAt(x - ox, z - oz), y = from + (to - from) * t;
        return soil ? list.at(-1).y : list.reduce((best, it) => Math.abs(it.y - y) < Math.abs(best - y) ? it.y : best, y === y ? Infinity : list.at(-1).y);
      };
    };
    const shut = (a, b) => { const [p, q] = [a, b].map(i => [net.nodes[i][0] + ox, net.nodes[i][1] + oz]), yes = blocked(p, q, footOf(a, b)); if (yes) low++; return yes; };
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
        if (kind >= 0 && !shut(a, b)) link(at[a], at[b], kind);
      }
    }
    // Connect opposite banks only where the sampled line crosses water once.
    const banks = at.map((a, i) => [a, net.nodes[i], net.floors[i], i]).filter(([, [x, z], floors]) =>
      floors.includes(land) && !waterAt(x, z) && [[18, 0], [-18, 0], [0, 18], [0, -18]].some(([dx, dz]) => waterAt(x + dx, z + dz)));
    for (let i = 0; i < banks.length; i++) {
      const [a, [ax, az], , from] = banks[i];
      let best, least = 160;
      for (let j = i + 1; j < banks.length; j++) {
        const [b, [bx, bz], , to] = banks[j], length = Math.hypot(bx - ax, bz - az);
        if (length < 12 || length >= least) continue;
        let wet = 0, first = 0, last = 0, valid = true;
        const count = Math.ceil(length / 4);
        for (let k = 1; k < count; k++) {
          const x = ax + (bx - ax) * k / count, z = az + (bz - az) * k / count;
          if (mainRiver(x, z)) { valid = false; break; }
          if (waterAt(x, z)) { wet++; first ||= k; last = k; }
        }
        if (!valid || wet < 3 || last - first + 1 !== wet || first * length / count > 24 || (count - last) * length / count > 24) continue;
        if (shut(from, to)) continue;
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
  // Pieces clipped on either side of a tile border do not always share the same centimetre. A deck and the street under it stay apart there too.
  // 3m 넘게 떨어진 같은 이름의 두 끝은 그 사이에 상판이 이어질 때만 잇는다. 나란한 두 상판 사이는 비어 있다.
  const topAt = (x, z) => {
    const col = Math.floor(x / size), row = Math.floor(z / size), u = x - (col + .5) * size, v = z - (row + .5) * size;
    return [-1, 0, 1].some(i => [-1, 0, 1].some(j => tops.get(`${col + i}_${row + j}`)?.bridges.some(deck => containsPoint(deck, [u - i * size, v - j * size]))));
  };
  const carries = (ax, az, bx, bz) => {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az));
    for (let i = 0, bare = 0; i <= n; i++) if ((bare = topAt(ax + (bx - ax) * i / n, az + (bz - az) * i / n) ? 0 : bare + 1) > 4) return false;
    return true;
  };
  const joinLow = (a, b) => { const [p, q] = [a, b].map(i => [nodes[i * 2], nodes[i * 2 + 1]]), from = heights.get(a)[0], to = heights.get(b)[0], yes = blocked(p, q, (x, z, t) => from + (to - from) * t); if (yes) low++; return yes; };
  const cells = new Map(), cell = 36, key = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell);
  for (const [a, name] of ends) {
    const x = nodes[a * 2], z = nodes[a * 2 + 1];
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
      for (const [b, other] of cells.get(key(x + u * cell, z + v * cell)) ?? []) {
        const gap = Math.hypot(x - nodes[b * 2], z - nodes[b * 2 + 1]);
        if (gap <= (name && name === other ? 36 : 3) && (gap <= 3 || carries(x, z, nodes[b * 2], nodes[b * 2 + 1])) && heights.get(a).some(y => heights.get(b).some(other => Math.abs(y - other) < underDeck + .15 * gap)) && !joinLow(a, b)) link(a, b, name && name === other ? 1 : 0);
      }
    }
    const address = key(x, z);
    if (!cells.has(address)) cells.set(address, []);
    cells.get(address).push([a, name]);
  }
  // 옆 조각으로 넘어가 끝나는 상판은 그 조각의 길과 같은 높이에서 만난다.
  for (const [x, z, y] of over) {
    const from = known.get(Math.round(x) + ',' + Math.round(z) + ',' + y.toFixed(1));
    if (from === undefined) continue;
    const next = new Map();
    for (let k = 0; k < links.length; k += 3) for (const [a, b] of [[links[k], links[k + 1]], [links[k + 1], links[k]]]) if (Math.hypot(nodes[a * 2] - x, nodes[a * 2 + 1] - z) < 60) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); }
    const own = new Set([from]);
    for (const a of own) for (const b of next.get(a) ?? []) own.add(b);
    let best, least = 25;
    for (let k = 0; k < links.length; k += 3) {
      const a = links[k], b = links[k + 1], ax = nodes[a * 2], az = nodes[a * 2 + 1], dx = nodes[b * 2] - ax, dz = nodes[b * 2 + 1] - az;
      if (own.has(a) || own.has(b)) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * t, pz = az + dz * t, gap = Math.hypot(px - x, pz - z);
      if (gap < least && heights.get(a).some(low => heights.get(b).some(high => Math.abs(low + (high - low) * t - y) < 1.5)) && carries(x, z, px, pz)) { best = [k, px, pz]; least = gap; }
    }
    if (!best) continue;
    const [k, px, pz] = best, [a, b, kind] = links.slice(k, k + 3), on = point(Math.round(px), Math.round(pz), y);
    heights.set(on, [...heights.get(on) ?? [], y]);
    if (on !== a && on !== b) { links[k + 1] = on; link(on, b, kind); }
    if (!joinLow(from, on)) link(from, on, 1);
  }
  const out = gzipSync(encodeRoads({ grid: [index.grid.west, index.grid.north], nodes, links: city === 'seoul' ? withoutLowLinks(nodes, links) : links, water }), { level: 9 });
  if (city === 'seoul' && out.length > 1_000_000) throw new Error('서울 도로망이 1MB를 넘습니다.');
  mkdirSync(new URL('navigation/', base), { recursive: true });
  writeFileSync(new URL('navigation/roads.bin.gz', base), out);
  console.log(city, nodes.length / 2, links.length / 3, out.length, '낮은 고가 선로 밑에서 뺀 길', low);
}
