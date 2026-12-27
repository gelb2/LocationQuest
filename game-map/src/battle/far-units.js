// 정본: [탱크와 적을 그리는 방법](../../../game-mode/README.md#탱크와-적을-그리는-방법)
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { unitLayer } from '../shared/unit-layers.js';
import { poses, rows, separate } from './far-pose.js';

/** 같은 기종과 단계의 차체·포탑·회전부를 잇는다. 원본도 이 정점을 가리키므로 정점 배열을 두 벌 두지 않는다.
 * 원본 각자의 경계체와 색인 수, 거리 단계, 그림자 모형은 유지한다. 잔해는 강철과 외피가 각각 한 구간이다. */
function join(parts) {
  let vertices = 0, indices = 0, dark = 0;
  for (const { geometry } of parts) {
    vertices += geometry.attributes.position.count;
    indices += geometry.index.count;
    dark += geometry.groups[0].count;
  }
  if (vertices > 65535) return;
  const attributes = {}, live = new Uint16Array(indices), burnt = new Uint16Array(indices);
  for (const [name, attr] of Object.entries(parts[0].geometry.attributes)) {
    attributes[name] = { array: new attr.array.constructor(vertices * attr.itemSize), itemSize: attr.itemSize };
  }
  const numbers = new Uint8Array(vertices);
  let offset = 0, next = 0, steel = 0, armor = dark;
  for (let i = 0; i < parts.length; i++) {
    const { geometry } = parts[i], { position } = geometry.attributes;
    for (const [name, attr] of Object.entries(geometry.attributes)) attributes[name].array.set(attr.array, offset * attr.itemSize);
    numbers.fill(i, offset, offset + position.count);
    const { array } = geometry.index, split = geometry.groups[0].count;
    for (let j = 0; j < array.length; j++) {
      const index = array[j] + offset;
      array[j] = live[next++] = index;
      burnt[j < split ? steel++ : armor++] = index;
    }
    offset += position.count;
  }
  attributes.pieceNumber = { array: numbers, itemSize: 1 };
  return { parts, dark, attributes, live, burnt };
}

function picture({ mesh, ids }, stride) {
  mesh.name = 'Battle models';
  mesh.geometry.instanceCount = 1;
  mesh.layers.set(unitLayer);
  mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return {
    mesh, ids, stride, transforms: poses(stride), limit: Math.floor(rows / stride),
    counts: new Uint8Array(stride), members: new Array(rows), active: false,
  };
}

/** 준비 때 기종별로 한 장을 만들고 전투에서는 보이는 부품의 변환만 적는다. */
export function farUnits(allocate) {
  const lookup = new WeakMap(), active = [], pools = [];
  let used = 0;
  return {
    dispose() { for (const pool of pools) pool.clear(); },
    /** 원본을 처음 올리기 전에 중간·먼 단계의 정점을 잇는다. */
    stage(first) {
      const models = [];
      for (const tier of [1, 2]) {
        const parts = [];
        for (const { object, geometry, material } of first.meshes(tier, true)) {
          if (object.userData.charred && object.receiveShadow && !object.renderOrder && geometry.groups.length === 2) parts.push({ geometry, material });
        }
        if (parts.length < 2 || parts.length > rows) continue;
        const data = join(parts);
        if (!data) continue;
        const pool = new ReusePool(2, i => {
          const entry = allocate(data, Boolean(i));
          if (!i) data.joined = entry.mesh.geometry;
          return picture(entry, parts.length);
        });
        pools.push(pool);
        const live = pool.dequeue(), wreck = pool.dequeue(), source = parts[0].material;
        live.mesh.material = live.transforms.paint(separate(source, live.ids[0]), source);
        const geometry = wreck.mesh.geometry;
        if (data.dark) geometry.addGroup(0, data.dark, 0);
        if (data.dark < data.burnt.length) geometry.addGroup(data.dark, data.burnt.length - data.dark, 1);
        for (let index = 0; index < parts.length; index++) {
          const part = parts[index];
          for (const name of Object.keys(part.geometry.attributes)) part.geometry.setAttribute(name, data.joined.attributes[name]);
          lookup.set(part.geometry, { live, wreck, index, material: part.material, burnt: undefined });
        }
        models.push({ tier, live, wreck });
      }
      return models;
    },
    /** 그을린 모습을 준비한 사본에서 실제 재질 두 개를 읽는다. 전환 중의 점묘 재질은 원본이 그린다. */
    *warm(models, burned) {
      for (const { tier, live, wreck } of models) {
        const { mesh } = live;
        yield { object: mesh, material: mesh.material, geometry: mesh.geometry, start: 0 };
        let paints;
        for (const { object, geometry } of burned.meshes(tier, true)) {
          const part = lookup.get(geometry);
          if (!part || !Array.isArray(object.material)) continue;
          paints = part.burnt = object.material;
        }
        if (!paints) continue;
        const object = wreck.mesh, { geometry } = object;
        object.material = paints.map((paint, i) => wreck.transforms.paint(separate(paint, wreck.ids[i]), paint));
        for (const group of geometry.groups) yield { object, geometry, material: object.material[group.materialIndex], start: group.start };
      }
    },
    take(object, camera, frustum) {
      const part = lookup.get(object.geometry);
      if (!part || !object.layers.test(camera.layers) || !object.receiveShadow || object.children.length || object.renderOrder ||
          object.isInstancedMesh && object.count !== 1 || object.matrixWorld.determinant() < 0) return false;
      const group = object.material === part.material ? part.live : object.material === part.burnt ? part.wreck : undefined;
      if (!group || group.counts[part.index] >= group.limit) return false;
      if (object.frustumCulled && !frustum.intersectsObject(object)) return true;
      if (!group.active) { active[used++] = group; group.active = true; }
      const copy = group.counts[part.index]++;
      group.members[copy * group.stride + part.index] = object;
      return true;
    },
    /** 부품별로 보이는 수가 다르면 모두 있는 만큼만 묶는다. 남은 것은 원래 메시로 한 번씩 그린다. */
    finish(list, end, camera) {
      for (let i = 0; i < used; i++) {
        const group = active[i], { mesh, stride, members, counts, transforms } = group;
        let n = group.limit;
        for (let k = 0; k < stride; k++) n = Math.min(n, counts[k]);
        if (n) {
          for (let k = 0; k < n * stride; k++) transforms.write(k, members[k], camera);
          mesh.geometry.instanceCount = n;
          list[end++] = mesh;
        }
        for (let k = 0; k < stride; k++) {
          for (let a = n; a < counts[k]; a++) list[end++] = members[a * stride + k];
          counts[k] = 0;
        }
        group.active = false;
      }
      used = 0;
      return end;
    },
  };
}
