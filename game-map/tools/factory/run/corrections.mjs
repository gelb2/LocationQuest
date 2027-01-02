// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md)
// 확인해 고친 값(corrections.json)을 조각에 건다. `buildings`는 건물 한 채씩의 값이고, `demolished`는 건물이 모두 헐린 정비구역이다: 구역의 블록과 해체를 마친 날만 적으면 그 안의 건물, 담, 가로등, 나무, 골목을 빼고 공사장 기록을 놓는다.
// 해체를 시작한 뒤에 사용승인을 받은 새 건물과 keep에 적은 존치 건물은 남긴다.
// 실행기(line.py)가 조각 단계 뒤에 부른다. 이미 건 조각에 다시 걸어도 결과가 같다. 마지막 줄에 대조표에서 빼야 할 건물 번호와 남긴 건물을 낸다.
// 전용 모형의 월대가 대신하는 옛 담과 포장은 replaced-yards.json에 번호로 적는다.
// 지도에 없던 새 건물은 new-buildings.json에 있다: 윤곽(parts), 층수, 높이와 그 자리에서 뺄 옛 도형(gone)을 적으면 조각에 세운다. 바닥 높이는 조각의 땅에서 읽는다. 윤곽을 적지 않은 줄은 지금 선 건물의 층수와 높이만 고친다.
//   node run/corrections.mjs <조각 폴더> <조각,조각,…>
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { encodeCoordinates } from '../../pack-tile-coordinates.mjs';

const here = new URL('.', import.meta.url).pathname, sha = body => createHash('sha256').update(body).digest('hex');
/** 새 건물 목록(new-buildings.json)을 고친 값의 줄로 편다: 세울 건물 한 줄, 뺄 옛 도형 한 채에 한 줄. */
export const newBuildings = (list = JSON.parse(readFileSync(join(here, 'new-buildings.json'))).buildings) => list.flatMap(({ key, tile, parts, gone = [], ...record }) => [{ key, tile, parts, record }, ...gone.map(old => ({ key: old, tile, gone: true }))]);
const listedDrops = list => Object.entries(list.tiles).flatMap(([tile, rows]) => rows.map(row => ({ ...row, tile })));
export const demolishedDrops = (list = JSON.parse(readFileSync(join(here, 'demolished.json')))) => listedDrops(list).map(row => ({ ...row, demolished: true }));
/** 뺄 도형: 겹친 건물(overlapped.json), 큰길 위에 적힌 건물(on-road.json)과 헐린 건물(demolished.json). 건물 번호가 아니라 도형 번호와 조각으로 적는다. */
export const overlapped = (...lists) => {
  const [first, ...rest] = lists.length ? lists : ['overlapped.json', 'on-road.json'].map(name => JSON.parse(readFileSync(join(here, name))));
  const drops = [first, ...rest].flatMap(listedDrops);
  if (!lists.length) drops.push(...demolishedDrops());
  return { drops, take: Object.entries(first.take).map(([id, { tile, ...record }]) => ({ id, tile, record })) };
};
/** 철거가 확정된 윤곽은 자기 조각의 가장자리에서도 뺀다. 겹친 도형은 본체가 남는 조각에 맞춘다. */
export const dropsFromEdge = (row, tile) => (row.demolished || row.tile !== tile) && (!row.stay || row.stay === tile);
export const corrections = () => { const fixed = JSON.parse(readFileSync(join(here, 'corrections.json'))); return { ...fixed, buildings: [...fixed.buildings, ...newBuildings()], overlaps: overlapped(), yards: JSON.parse(readFileSync(join(here, 'replaced-yards.json'))) }; };
/** 조각의 땅 높이 격자에서 한 점의 높이를 읽는다. */
export const heightAt = ({ origin, pitch, cols, rows, heights }, x, z) => {
  const col = (x - origin[0]) / pitch, row = (z - origin[1]) / pitch, c = Math.min(Math.max(Math.floor(col), 0), cols - 2), r = Math.min(Math.max(Math.floor(row), 0), rows - 2), a = Math.min(Math.max(col - c, 0), 1), b = Math.min(Math.max(row - r, 0), 1), at = r * cols + c;
  return heights[at] * (1 - a) * (1 - b) + heights[at + 1] * a * (1 - b) + heights[at + cols] * (1 - a) * b + heights[at + cols + 1] * a * b;
};
/** 빈 값(null)은 그 항목을 지운다. */
export const patch = (into, values = {}) => { for (const [key, value] of Object.entries(values)) if (value === null) delete into[key]; else into[key] = value; return into; };
/** 조각의 설정에 고친 설정을 건다. 지도에 넣기(publish.mjs)가 부른다. */
export function correctSettings(tile, entries, { buildings } = corrections()) { for (const one of buildings) if (one.tile === tile && !one.gone && one.settings && entries[one.key]) patch(entries[one.key], one.settings); }

export const within = (ring, [x, z]) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) hit = !hit; } return hit; };
/** 도형의 점 가운데 구역 안에 든 몫. 닫힌 윤곽은 가운데 점도 센다. */
const share = (ring, shape) => { const points = [...shape]; if (shape.length > 3) points.push([0, 1].map(k => shape.slice(1).reduce((sum, p) => sum + p[k], 0) / (shape.length - 1))); return points.filter(p => within(ring, p)).length / points.length; };
const open = plain => JSON.parse(existsSync(plain + '.gz') ? gunzipSync(readFileSync(plain + '.gz')) : readFileSync(plain));
const areaOf = ring => Math.abs(ring.reduce((sum, [x, z], i) => { const [p, q] = ring[(i + 1) % ring.length]; return sum + x * q - p * z; }, 0)) / 2;
/** 윤곽의 넓이 가운데 구역 안에 든 몫: 윤곽을 촘촘한 점으로 채워 센다. */
const covered = (ring, shape) => { const [xs, zs] = [0, 1].map(k => shape.map(p => p[k])), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; let all = 0, hit = 0; for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const p = [x0 + (x1 - x0) * (i + .5) / 24, z0 + (z1 - z0) * (j + .5) / 24]; if (within(shape, p)) { all++; if (within(ring, p)) hit++; } } return all ? hit / all : share(ring, shape); };
/** 네모 [-half, half]로 자른 닫힌 윤곽. */
export function clipTo(ring, half) {
  let out = ring;
  for (const [axis, side] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
    const next = [], inside = p => p[axis] * side <= half;
    out.forEach((p, i) => { const q = out[(i + 1) % out.length], t = (half * side - p[axis]) / (q[axis] - p[axis]); if (inside(p)) next.push(p); if (inside(p) !== inside(q)) next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); });
    out = next;
  }
  return out.length > 2 ? [...out, out[0]].map(p => p.map(v => Math.round(v * 100) / 100)) : [];
}
// 구역 안에서 뺄 것. 행정 경계나 도시계획처럼 땅에 서 있지 않은 기록은 남긴다.
const stays = new Set(['admin_area', 'zoning', 'planned_road', 'sheet_area', 'safe_route', 'rail_line', 'place_name']);

export function correctTiles(folder, ids, { buildings, demolished, overlaps = { drops: [], take: [] }, yards } = corrections()) {
  const indexFile = join(folder, 'index.json'), index = JSON.parse(readFileSync(indexFile)), { west, north, size } = index.grid, half = size / 2, done = [], drop = new Set(), kept = [], cleared = {};
  const grounds = new Map(), groundOf = id => { if (!grounds.has(id)) grounds.set(id, open(join(folder, id, 'elevation-' + index.tiles[id].layers.elevation[0].slice(0, 12)) + '.json').data); return grounds.get(id); };
  for (const id of ids.filter(id => index.tiles[id])) {
    const [east, south] = id.split('_').map(Number), ox = west + (east + .5) * size, oy = north - (south + .5) * size, tile = index.tiles[id];
    const zones = (demolished ?? []).flatMap(zone => zone.blocks.map((block, number) => ({ zone, number, ring: block.map(([x, y]) => [x - ox, oy - y]) }))).filter(({ ring }) => ring.some(([x, z]) => Math.abs(x) < half + 60 && Math.abs(z) < half + 60) || within(ring, [0, 0]));
    const ours = buildings.filter(one => { const [x, z] = one.tile.split('_').map(Number); return Math.abs(x - east) < 2 && Math.abs(z - south) < 2; });
    // 가장자리 층에는 이웃 조각의 건물이 적혀 있다. 두 조각에 든 건물은 남는 조각의 가장자리에서만 지운다.
    const beside = ({ tile: home }) => { const [x, z] = home.split('_').map(Number); return Math.abs(x - east) < 2 && Math.abs(z - south) < 2; };
    const covers = overlaps.drops.filter(beside);
    const leave = {
      structures: new Set(covers.filter(one => one.tile === id).map(one => one.id)),
      edge: new Set(covers.filter(one => dropsFromEdge(one, id)).map(one => one.id)),
    };
    const given = new Map(overlaps.take.filter(beside).map(one => [one.id, one.record]));
    const file = (layer, key) => join(folder, id, `${layer}-${key}`), change = (layer, edit) => {
      if (!tile.layers[layer]) return;
      const [digest, , packed] = tile.layers[layer], plain = file(layer, digest.slice(0, 12)) + '.json', zipped = existsSync(plain + '.gz'), body = JSON.parse(zipped ? gunzipSync(readFileSync(plain + '.gz')) : readFileSync(plain)), before = JSON.stringify(body);
      edit(body.data); const text = JSON.stringify(body); if (text === before) return;
      const raw = Buffer.from(text), hash = sha(raw), name = file(layer, hash.slice(0, 12)) + '.json';
      rmSync(plain + (zipped ? '.gz' : '')); if (packed && existsSync(file(layer, packed) + '.bin.gz')) rmSync(file(layer, packed) + '.bin.gz');
      if (zipped) writeFileSync(name + '.gz', gzipSync(raw, { level: 9 })); else writeFileSync(name, raw);
      tile.layers[layer] = [hash, raw.length];
      if (packed) { const tight = encodeCoordinates(raw), key = sha(tight).slice(0, 12); writeFileSync(file(layer, key) + '.bin.gz', gzipSync(tight, { level: 9 })); tile.layers[layer].push(key); }
      done.push(`${id}/${layer}`);
    };
    // 한 블록을 통째로 덮는 횡단보도 면(자료의 외곽선이 길 밖으로 이어진 것)은 횡단보도가 아니다.
    // 전용 모형이 대신하는 옛 담과 포장(replaced-yards.json)도 길 층에서만 고친다.
    const yard = yards?.tiles[id];
    change('street', data => {
      if (data.crosswalks) data.crosswalks = data.crosswalks.filter(item => !(item.ring?.length > 3 && areaOf(item.ring) > 1000));
      if (!yard) return;
      const replaced = new Set(yard.drop);
      for (const name of ['fences', 'roadSurfaces']) if (data[name]) data[name] = data[name].filter(item => !replaced.has(item.id));
      for (const surface of yard.add ?? []) if (!data.roadSurfaces.some(item => item.id === surface.id)) data.roadSurfaces.push(surface);
    });
    if (!zones.length && !ours.length && !covers.length && !given.size) continue;
    const standing = (item, zone) => zone.keep.includes(item.sourceId) || item.year > Number(zone.started.slice(0, 4));
    const razed = item => { for (const { zone, ring } of zones) if (covered(ring, item.ring) >= .5) { if (standing(item, zone)) { kept.push({ zone: zone.name, key: item.sourceId, year: item.year }); return false; } cleared[zone.name] = (cleared[zone.name] ?? new Set()).add(item.sourceId); drop.add(item.sourceId); return true; } return false; };
    // 새 건물은 제 조각의 structures에 세우고, 이웃 조각의 가장자리 32m 안에 들면 그 조각의 edge에도 적는다(build_tiles.py와 같은 거리).
    const fresh = ours.filter(one => one.parts), keys = new Set(fresh.map(one => one.key)), rounded = value => Math.round(value * 100) / 100;
    const raised = fresh.flatMap(({ key, tile: home, parts, record }) => {
      const [x, z] = home.split('_').map(Number), dx = (x - east) * size, dz = (z - south) * size, move = ([a, b]) => [rounded(a + dx), rounded(b + dz)], grid = groundOf(home);
      return parts.map(({ ring, holes = [], point }, part) => ({ id: `${key}:${part}`, source: key.startsWith('osm/') ? 'osm' : 'gis_buildings', sourceId: key, ...record, ring: ring.map(move), holes: holes.map(hole => hole.map(move)), point: move(point), baseY: rounded(heightAt(grid, ...point)) }))
        .filter(item => home === id || item.ring.some(([a, b]) => Math.max(Math.abs(a), Math.abs(b)) <= half + 32)).map(item => [home === id ? 'structures' : 'edge', item]);
    });
    for (const layer of ['structures', 'edge']) change(layer, data => {
      if (raised.some(([where]) => where === layer) || fresh.length && data.buildings) data.buildings = [...(data.buildings ?? []).filter(item => !keys.has(item.sourceId)), ...raised.filter(([where]) => where === layer).map(([, item]) => item)];
      for (const one of ours) {
        if (one.parts) continue;
        if (one.gone) { if (data.buildings) data.buildings = data.buildings.filter(item => item.sourceId !== one.key); }
        else if ((layer === 'structures') === (one.tile === id)) for (const item of data.buildings ?? []) if (item.sourceId === one.key) patch(item, one.record);
      }
      if (data.buildings) data.buildings = data.buildings.filter(item => !leave[layer].has(item.id) && !razed(item));
      for (const item of data.buildings ?? []) if (given.has(item.id)) patch(item, given.get(item.id));
      if (data.trees && zones.length) data.trees = data.trees.filter(item => !zones.some(({ ring }) => within(ring, item.point)));
    });
    if (!zones.length) continue;
    const out = item => { const shape = item.ring ?? item.path ?? (item.point ?? item.center ? [item.point ?? item.center] : []); return !shape.length || !zones.some(({ ring }) => item.ring ? covered(ring, shape) >= .5 : share(ring, shape) >= .7); };
    change('mobility', data => { data.roads = data.roads.filter(out); });
    change('vegetation', data => { data.trees = data.trees.filter(out); });
    change('street', data => {
      for (const name of ['roadSurfaces', 'crosswalks', 'humps', 'parkingLots', 'lamps', 'stops', 'signals', 'fences']) if (data[name]) data[name] = data[name].filter(out);
      const own = `site/demolished/${id}/`;
      data.records = (data.records ?? []).filter(row => !String(row.id).startsWith(own) && (stays.has(row.role) || out(row)));
      zones.forEach(({ zone, ring }, number) => { const cut = clipTo(ring, half); if (cut.length > 3) data.records.push({ id: own + number, source: 'street_objects', role: 'site', attrs: { state: zone.state, phase: 'cleared', name: zone.name, from: zone.sources[0] }, ring: cut, holes: [], point: [0, 1].map(k => Math.round(cut.slice(1).reduce((sum, p) => sum + p[k], 0) / (cut.length - 1) * 100) / 100) }); });
    });
  }
  // 대조표의 값 대신 고친 조각의 값으로 외벽을 정할 건물: 뺀 것과 다시 지은 것.
  for (const one of buildings) if (ids.includes(one.tile) && (one.gone || one.parts || one.record?.ring || one.record?.floors || one.record?.heightM)) drop.add(one.key);
  // 구역에서 뺀 건물은 다음 실행의 조각에는 없으므로 목록을 이어 적는다.
  const bookFile = join(folder, '../cleared.json'), book = existsSync(bookFile) ? JSON.parse(readFileSync(bookFile)) : {};
  for (const [name, keys] of Object.entries(cleared)) book[name] = [...new Set([...(book[name] ?? []), ...keys])].sort();
  if (Object.keys(cleared).length) writeFileSync(bookFile, JSON.stringify(book, null, 1));
  const names = new Set((demolished ?? []).map(zone => zone.name)); for (const [name, keys] of Object.entries(book)) if (names.has(name)) keys.forEach(key => drop.add(key));
  if (done.length) { index.revision = sha(JSON.stringify(index.tiles)); writeFileSync(indexFile, JSON.stringify(index)); }
  return { 바꾼층: done, 대조표에서뺄것: [...drop], 해체구역: Object.fromEntries(Object.entries(book).map(([name, keys]) => [name, keys.length])), 남긴새건물: kept };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [folder, tiles] = process.argv.slice(2); if (!tiles) throw new Error('조각 폴더와 조각 목록을 준다.');
  console.log(JSON.stringify(correctTiles(folder, tiles.split(','))));
}
