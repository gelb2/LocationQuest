// 정본: [숨긴 풀](../../../design/RENDERING-STRATEGY-CANON.md#숨긴-풀)
// 공중·바닥·여분 묶음은 그림자 층이 달라 따로 보관한다. 본 화면만 같은 도형과 재질의 행렬을 이어서 쓴다.
import { unitLayer } from '../shared/unit-layers.js';

function span(geometry) {
  const { uv } = geometry.attributes;
  let right = 0;
  for (let i = 0; i < uv.count; i++) right = Math.max(right, uv.getX(i));
  return right;
}

/** 각 창 폭의 상자 셋은 U 좌표의 오른쪽 끝만 다르다. 묶음에 적혀 있던 값을 그대로 읽는다. */
export function instancePlans(meshes, boxes) {
  const groups = new Map(), plans = [], widths = new Map(boxes.map(box => [box, span(box)]));
  for (const mesh of meshes) {
    const { material, geometry } = mesh;
    if (!material.isMeshStandardMaterial || material.transparent || mesh.instanceColor || !mesh.receiveShadow || mesh.renderOrder) continue;
    const box = widths.has(geometry), shape = box ? boxes[0] : geometry;
    let matches = groups.get(shape);
    if (!matches) groups.set(shape, matches = new Map());
    let plan = matches.get(material);
    if (!plan) {
      const sources = box ? widths : new Map([[shape, 0]]);
      plan = { shape, source: material, sources, box, limit: 0, total: 0 };
      matches.set(material, plan);
    }
    // 같은 도형이 한 번만 등록됐으면 원본으로 충분하다.
    if (++plan.total === 2) plans.push(plan);
    plan.limit = Math.min(1024, plan.limit + mesh.instanceMatrix.count);
  }
  return plans;
}

function widthOf(material, source) {
  const key = source.customProgramCacheKey() + '|battle-width';
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer);
    const uv = '#include <uv_vertex>';
    if (!shader.vertexShader.includes(uv)) throw new Error('파편의 버텍스 셰이더에서 UV를 찾지 못했습니다.');
    shader.vertexShader = 'attribute float pieceWidth;\n' + shader.vertexShader.replace(uv,
      'vec2 pieceUv = vec2(uv.x > 0.0 ? pieceWidth : 0.0, uv.y);\n#define uv pieceUv\n' + uv + '\n#undef uv');
  };
}

function upload(attribute, range, first, count) {
  range.start = first * attribute.itemSize;
  range.count = (count - first) * attribute.itemSize;
  attribute.clearUpdateRanges();
  attribute.updateRanges.push(range);
  attribute.needsUpdate = true;
}

function finish(group) {
  const { mesh, members, last, sizes, versions, widths, count, sources } = group;
  const target = mesh.instanceMatrix, width = mesh.geometry.attributes.pieceWidth;
  let first = Infinity, start = 0;
  for (let i = 0; i < count; i++) {
    const part = members[i], from = part.instanceMatrix, n = part.count, value = sources.get(part.geometry);
    if (last[i] !== part || versions[i] !== from.version || sizes[i] !== n || widths[i] !== value) {
      first = Math.min(first, start);
      last[i] = part;
      versions[i] = from.version;
      sizes[i] = n;
      widths[i] = value;
    }
    if (first !== Infinity) {
      const to = start * 16;
      if (to + from.array.length <= target.array.length) target.array.set(from.array, to);
      else for (let k = 0; k < n * 16; k++) target.array[to + k] = from.array[k];
      if (width) width.array.fill(value, start, start + n);
    }
    start += n;
  }
  last[count] = undefined;
  mesh.count = start;
  if (first === Infinity) return;
  upload(target, group.matrixRange, first, start);
  if (width) upload(width, group.widthRange, first, start);
}

export function farInstances(plans) {
  const byShape = new Map(), used = [];
  for (const plan of plans) {
    const { mesh, source, sources, box, limit } = plan;
    mesh.name = 'Battle debris';
    mesh.receiveShadow = true;
    mesh.layers.set(unitLayer);
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.frustumCulled = false;
    if (box) widthOf(mesh.material, source);
    // 맨 앞 묶음 하나 뒤에 여분 묶음이 붙을 수 있다. 256개 단위의 여분을 위한 자리도 잡는다.
    const size = plan.total + Math.ceil(limit / 256);
    const group = { mesh, sources, limit, count: 0, n: 0, at: 0, members: new Array(size), last: new Array(size),
      versions: new Float64Array(size), widths: new Float64Array(size), sizes: new Uint32Array(size),
      matrixRange: { start: 0, count: 0 }, widthRange: { start: 0, count: 0 } };
    for (const geometry of sources.keys()) {
      if (!byShape.has(geometry)) byShape.set(geometry, new Map());
      byShape.get(geometry).set(source, group);
    }
  }
  let active = 0;
  return {
    /** 처음 하나는 원본을 그대로 둔다. 둘째를 만날 때 둘을 한 자리로 바꾼다. */
    take(object, picture, at, frustum) {
      if (object.instanceColor || !object.receiveShadow || object.renderOrder || object.children.length || !object.layers.isEnabled(unitLayer)) return false;
      const group = byShape.get(object.geometry)?.get(object.material);
      if (!group) return false;
      if (!object.count || object.frustumCulled && !frustum.intersectsObject(object)) return true;
      if (group.count === group.members.length || group.n + object.count > group.limit) return false;
      group.members[group.count++] = object;
      group.n += object.count;
      if (group.count === 1) {
        used[active++] = group;
        group.at = at;
        return false;
      }
      picture[group.at] = group.mesh;
      return true;
    },
    finish() {
      for (let i = 0; i < active; i++) {
        const group = used[i];
        if (group.count > 1) finish(group);
        group.count = group.n = 0;
      }
      active = 0;
    },
  };
}
