// 정본: [2D와 3D 동시 개발](../../design/GRAPHICS-RENDERING-CANON.md#2d와-3d-동시-개발)
import { isDeepStrictEqual as same } from 'node:util';
import { roadIsFootpath } from '../../game-map/src/mapped/road-roles.js';
import { sections } from '../../game-map/src/mapped/viaducts.js';

export function results() {
  const counts = {}, errors = {}, examples = {};
  return {
    counts, errors, examples,
    count(name, n = 1) { counts[name] = (counts[name] ?? 0) + n; },
    miss(name, tile, id) {
      errors[name] = (errors[name] ?? 0) + 1;
      (examples[name] ??= []).length < 3 && examples[name].push([tile, id]);
    },
  };
}

// 원점 이동에만 1mm 미만을 허용한다. 같은 조각 안의 두 보정 결과는 저장값 그대로 비교한다.
function moved(a, b, [x, z]) {
  return !a ? !b : Boolean(b && Math.hypot(a[0] + x - b[0], a[1] + z - b[1]) < .001);
}
function line(a, b, shift) {
  return a?.length === b?.length && (!a || a.every((p, i) => moved(p, b[i], shift)));
}
function outline(a, b, shift) {
  return line(a.ring, b.ring, shift) && (a.holes ?? []).length === (b.holes ?? []).length &&
    (a.holes ?? []).every((ring, i) => line(ring, b.holes[i], shift));
}

// 번호가 두 번 나와도 덮어쓰지 않고 하나씩 짝짓는다.
export function buildings(expected, actual, shift, out, tile, stage) {
  const left = new Map();
  for (const b of actual) {
    if (!left.has(b.id)) left.set(b.id, []);
    left.get(b.id).push(b);
  }
  for (const a of expected) {
    const b = left.get(a.id)?.shift();
    const fail = what => out.miss(stage + '.' + what, tile, a.id);
    if (!b) { fail('missing'); continue; }
    if (!moved(a.point, b.point, shift)) fail('point');
    if (!outline(a, b, shift)) fail('outline');
    for (const key of ['sourceId', 'heightM', 'baseY', 'roofRiseM', 'roof', 'followRidge', 'vworldTop', 'settings']) {
      if (!same(a[key], b[key])) fail(key);
    }
    if (a.floors && b.floors !== a.floors) fail('floors');
  }
  for (const rows of left.values()) for (const b of rows) out.miss(stage + '.extra', tile, b.id);
}

export function streets(data, flat, out, tile) {
  const { world, shift, data: two } = flat, [x, z] = shift, box = [x - 2048, z - 2048, x + 2048, z + 2048];
  const { roads, bridges, bikePaths } = data.mobility, { roadSurfaces, humps, crosswalks } = data.street;
  // 중심선의 모든 점과 순서가 같으면 같은 끝점과 선분을 잇는다. 선을 따로 스냅하지 않는다.
  for (const [name, a, b] of [
    ['roads', roads, two.mobility.roads], ['bridges', bridges, two.mobility.bridges], ['bikePaths', bikePaths, two.mobility.bikePaths],
    ['surfaces', roadSurfaces, two.street.roadSurfaces], ['crosswalks', crosswalks, two.street.crosswalks], ['humps', humps, two.street.humps],
    ['footbridges', data.street.footbridges ?? [], two.street.footbridges ?? []],
    ['strips', data.viaducts?.strips ?? [], two.viaducts?.strips ?? []], ['records', data.street.records ?? [], two.street.records ?? []],
  ]) {
    out.count(name, a.length);
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (!same(a[i], b[i])) out.miss(name, tile, a[i]?.id ?? i);
  }
  const planned = Map.groupBy(world.plan(box), p => p.kind);
  function check(kind, rows) {
    const seen = planned.get(kind) ?? [];
    for (let i = 0; i < Math.max(rows.length, seen.length); i++) {
      const a = rows[i], b = seen[i];
      if (!a || !b || !outline(a, b, shift) || !moved(a.center, b.center, shift) || !same(a.axis, b.axis)) out.miss('draw.' + kind, tile, a?.id ?? i);
    }
  }
  const open = roads.filter(r => !r.recorded && r.source === 'osm');
  check('lane', open.filter(r => !r.block && !roadIsFootpath(r)));
  check('trail', open.filter(r => !r.block && roadIsFootpath(r) && r.role !== 'cycleway'));
  check('bike', [...bikePaths, ...open.filter(r => !r.block && r.role === 'cycleway')]);
  check('road', roadSurfaces.filter(r => r.role !== 'sidewalk'));
  check('walk', [...roadSurfaces.filter(r => r.role === 'sidewalk'), ...open.filter(r => r.block)]);
  // 2D와 3D 모두 칠하지 않은 횡단보도(unpainted)는 그리지 않는다.
  check('stripe', crosswalks.filter(row => !row.unpainted));
  check('hump', humps);
  check('deck', bridges);
  const paths = world.middles(box), middle = roads.flatMap(r => r.middles ?? []);
  for (let i = 0; i < Math.max(paths.length, middle.length); i++) {
    const a = middle[i], b = paths[i];
    if (!a || !b || a.widthM !== b.widthM || !line(a.path, b.path, shift)) out.miss('middle', tile, i);
  }
  out.count('middles', middle.length);
  const raised = world.decks(box);
  let n = 0;
  for (const strip of data.viaducts?.strips ?? []) {
    const rows = sections(strip);
    for (let i = 1; i < rows.length; i++) {
      const part = raised[n++];
      if (!part || part.rail !== Boolean(strip.rail) || part.foot !== Boolean(strip.foot) ||
        [part.a, part.b].some((b, j) => {
          const a = rows[i - 1 + j];
          return a.y !== b.y || a.left !== b.left || a.right !== b.right || !moved(a.l, b.l, shift) || !moved(a.r, b.r, shift);
        })) out.miss('deckSection', tile, n);
    }
  }
  if (n !== raised.length) out.miss('deckCount', tile, raised.length);
  out.count('deckSections', n);
  for (const road of roads) {
    for (const path of road.centerlines ?? []) {
      out.count('centerlines');
      out.count('centerVertices', path.length);
    }
    if (road.block) out.count('blocks');
    if (road.role === 'cycleway' || roadIsFootpath(road)) out.count('paths');
  }
  out.count('tunnels', (data.street.records ?? []).filter(row => row.role === 'tunnel_area').length);
}
