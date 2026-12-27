// 정본: [지도 거리 단계](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 지도 조각별로 사라지거나 넘어지는 시설이다. 원본은 조각이 관리하고 본 화면을 그리는 동안만 한데 모은다.
import { detailLayer } from '../world-real/detail-range/names.js';
import { boxKind } from '../world-real/street-fixtures.js';
import { poses, rows } from './far-pose.js';

const fixtures = new Set(['Street posts', 'Street lamps', 'Street boxes', 'Signal light']);
const mask = 1 << detailLayer;

function eligible(o) {
  return o.isInstancedMesh && !o.instanceColor && !o.children.length && !o.renderOrder && o.receiveShadow &&
    (fixtures.has(o.name) || o.name === 'Bus stops' && o.userData.range?.[0] > 0) && o.layers.mask === mask &&
    o.geometry.attributes.lodDither && !o.geometry.attributes.coverOwner && o.material.isMeshStandardMaterial && !o.material.transparent;
}

/** 가로등과 신호등 기둥은 같은 금속이다. 신호등 불빛은 모양이 같지만 위치와 색이 다르다. */
function same(shape, geometry) {
  return shape.attributes.position.count === geometry.attributes.position.count && shape.index?.count === geometry.index?.count &&
    boxKind(shape) === boxKind(geometry);
}

function fits(plan, mesh, geometry) {
  const { source, shape } = plan, m = mesh.material;
  return plan.name === mesh.name && same(shape, geometry) && source.color.equals(m.color) && source.emissive.equals(m.emissive) &&
    source.side === m.side && source.metalness === m.metalness && source.roughness === m.roughness && source.map === m.map &&
    source.customProgramCacheKey() === m.customProgramCacheKey();
}

/** 화면 열기 전에 실제로 받은 형상과 재질만 준비한다. 정점을 이미 놓은 조각은 쓰러뜨릴 때 쓰는 같은 원형에서 읽는다. */
export function streetPlans(tiles, stock) {
  const plans = [], saved = Array.from(stock).filter(o => fixtures.has(o.material.name));
  const built = new Map();
  function consider(object) {
    if (!eligible(object)) return;
    const make = object.userData.make;
    if (make && !built.has(make)) built.set(make, make());
    let shape = make ? built.get(make) : object.geometry;
    if (!shape.attributes.position || plans.some(plan => fits(plan, object, shape))) return;
    if (!shape.attributes.position.array) {
      shape = saved.find(o => o.material.name === object.name && o.material.emissive.equals(object.material.emissive) && same(o.geometry, shape))?.geometry;
    }
    if (shape?.attributes.position.array) plans.push({ shape, source: object.material, name: object.name });
  }
  for (const tile of tiles.values()) tile.group.traverse(consider);
  return plans;
}

function visible(object) {
  for (let node = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

function copy(from, to, start, n) {
  const offset = start * to.itemSize;
  if (offset + from.array.length <= to.array.length) to.array.set(from.array, offset);
  else for (let i = 0; i < n * to.itemSize; i++) to.array[offset + i] = from.array[i];
}

/** 조각 안의 좌표는 그대로 두고 각 조각의 세계·시점 행렬을 별도로 보낸다. */
function fill(group, camera) {
  const { mesh, members, transforms, last, versions, fades, sizes, updates } = group;
  const { lodDither, pieceNumber } = mesh.geometry.attributes;
  let offset = 0, first = Infinity;
  for (let i = 0; i < group.count; i++) {
    const object = members[i], matrix = object.instanceMatrix, fade = object.geometry.attributes.lodDither, n = object.count;
    transforms.write(i, object, camera);
    if (object !== last[i] || n !== sizes[i] || versions[i] !== matrix.version || fades[i] !== fade.version) {
      last[i] = object;
      sizes[i] = n;
      versions[i] = matrix.version;
      fades[i] = fade.version;
      first = Math.min(first, offset);
    }
    if (first !== Infinity) {
      copy(matrix, mesh.instanceMatrix, offset, n);
      copy(fade, lodDither, offset, n);
      pieceNumber.array.fill(i, offset, offset + n);
    }
    offset += n;
  }
  last[group.count] = undefined;
  mesh.count = offset;
  mesh.material.emissiveIntensity = members[0].material.emissiveIntensity;
  if (first === Infinity) return;
  for (let i = 0; i < updates.length; i++) {
    const { attribute, range } = updates[i];
    range.start = first * attribute.itemSize;
    range.count = (offset - first) * attribute.itemSize;
    attribute.clearUpdateRanges();
    attribute.updateRanges.push(range);
    attribute.needsUpdate = true;
  }
}

export function farStreets(plans, tiles) {
  const groups = plans.map(({ mesh, source }) => {
    const transforms = poses();
    transforms.paint(mesh.material, source);
    Object.defineProperty(mesh.material, 'emissiveIntensity', { value: source.emissiveIntensity, writable: true });
    mesh.name = 'Battle street';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.frustumCulled = false;
    mesh.layers.set(detailLayer);
    const { lodDither, pieceNumber } = mesh.geometry.attributes;
    const updates = [mesh.instanceMatrix, lodDither, pieceNumber].map(attribute => ({ attribute, range: { start: 0, count: 0 } }));
    return { mesh, source, transforms, updates, count: 0, members: new Array(rows), last: new Array(rows + 1),
      sizes: new Uint32Array(rows), versions: new Float64Array(rows), fades: new Float64Array(rows) };
  });
  // 지도가 여는 조각만 나열한다. 차례에 없는 시설과 아직 모형을 받지 못한 정류장은 원본을 그린다.
  const objects = [], owners = [], routes = [], shapes = [], paints = [];
  let owner;
  function assign(i) {
    const object = objects[i], geometry = shapes[i] = object.geometry;
    paints[i] = object.material;
    routes[i] = undefined;
    if (!geometry.attributes.position || !eligible(object)) return;
    for (let k = 0; k < plans.length; k++) if (fits(plans[k], object, geometry)) { routes[i] = groups[k]; break; }
  }
  function collect(object) {
    if (!eligible(object) || objects.includes(object)) return;
    owners.push(owner);
    objects.push(object);
    assign(objects.length - 1);
  }
  function join(tile, root) {
    owner = tile;
    root.traverse(collect);
    owner = undefined;
  }
  for (const tile of tiles.values()) join(tile, tile.group);
  function restore() {
    for (let k = 0; k < groups.length; k++) {
      const group = groups[k];
      if (group.count > 1) for (let i = 0; i < group.count; i++) group.members[i].layers.mask = mask;
      group.count = 0;
    }
  }
  return {
    join, restore,
    forgetTile(tile) {
      let n = 0;
      for (let i = 0; i < owners.length; i++) if (owners[i] !== tile) {
        objects[n] = objects[i];
        owners[n] = owners[i];
        routes[n] = routes[i];
        shapes[n] = shapes[i];
        paints[n++] = paints[i];
      }
      objects.length = owners.length = routes.length = shapes.length = paints.length = n;
      for (let i = 0; i < groups.length; i++) { groups[i].last.fill(undefined); groups[i].members.fill(undefined); }
    },
    append(list, end, camera, frustum) {
      if (!camera.layers.isEnabled(detailLayer)) return end;
      for (let i = 0; i < objects.length; i++) {
        const object = objects[i];
        if (!object.count || object.layers.mask !== mask || !object.material.visible || object.material.transparent || !visible(object) ||
          !object.geometry.attributes.position || object.frustumCulled && !frustum.intersectsObject(object)) continue;
        if (shapes[i] !== object.geometry || paints[i] !== object.material) assign(i);
        const group = routes[i];
        if (!group || group.count === rows || !group.source.color.equals(object.material.color) || !group.source.emissive.equals(object.material.emissive)) continue;
        if (!group.count) group.used = 0;
        if (group.used + object.count > group.mesh.instanceMatrix.count ||
          group.count && group.members[0].material.emissiveIntensity !== object.material.emissiveIntensity) continue;
        group.members[group.count++] = object;
        group.used += object.count;
      }
      for (let k = 0; k < groups.length; k++) {
        const group = groups[k];
        if (group.count > 1) { fill(group, camera); list[end++] = group.mesh; }
      }
      // 모두 준비한 다음 본 화면에서만 원본을 뺀다. 이 층은 해 그림자와 강 반사에 들어가지 않는다.
      for (let k = 0; k < groups.length; k++) {
        const group = groups[k];
        if (group.count > 1) for (let j = 0; j < group.count; j++) group.members[j].layers.mask = 0;
      }
      return end;
    },
  };
}
