// 정본: [숨긴 풀](../../../design/RENDERING-STRATEGY-CANON.md#숨긴-풀)
import { Frustum, Matrix4, Vector4 } from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { preparePass, writePose } from './piece-pose.js';

const frustum = new Frustum(), clip = new Matrix4(), center = new Vector4();
const byDepth = (a, b) => a.z - b.z || a.object.id - b.object.id;

function update(page) {
  const { fields, begin, end, first, last } = page;
  if (begin >= end && first >= last) return;
  for (let i = 0; i < fields.length; i++) {
    const { name, attribute, range } = fields[i];
    const owner = name === 'coverOwner', low = owner ? first : begin, high = owner ? last : end;
    if (low >= high) continue;
    const from = low * attribute.itemSize, to = high * attribute.itemSize;
    // 그림자에서 먼저 보인 조각도 본 화면에서 쓸 때까지 구간을 보존한다.
    if (attribute.updateRanges.length) {
      const stop = Math.max(to, range.start + range.count);
      range.start = Math.min(from, range.start);
      range.count = stop - range.start;
    } else {
      range.start = from;
      range.count = to - from;
      attribute.updateRanges.push(range);
    }
    attribute.needsUpdate = true;
  }
  page.begin = page.first = Infinity;
  page.end = page.last = 0;
}

/** cut.js는 칸을 빌려줄 때마다 position을 다시 쓰고, 가림 번호는 나중에도 고친다. 기울기와 위치는 행렬표에서만 변한다. */
function store(page, slot, geometry, count, stats) {
  const from = geometry.attributes, index = geometry.index?.array;
  const placed = slot.generation === page.generation && slot.size >= count;
  const full = !placed || slot.position !== from.position.version || slot.count < count;
  if (!full && slot.owner === from.coverOwner.version) return true;
  if (!placed && page.next + count > page.room) { page.renew = true; return false; }
  const { fields } = page;
  // 전용 모형의 색 성분 수가 다르면 원본을 그대로 그린다.
  for (let i = 0; i < fields.length; i++) {
    const { name, attribute } = fields[i], src = from[name];
    if (!src?.array || src.itemSize !== attribute.itemSize || src.normalized !== attribute.normalized || src.array.constructor !== attribute.array.constructor) return false;
  }
  if (!placed) {
    slot.start = page.next;
    slot.size = count;
    slot.generation = page.generation;
    page.next += count;
  }
  const { start } = slot;
  for (let i = 0; i < fields.length; i++) {
    const { name, attribute: { array, itemSize } } = fields[i];
    if (!full && name !== 'coverOwner') continue;
    const src = from[name].array, length = count * itemSize, at = start * itemSize;
    if (index) {
      for (let v = 0, to = at; v < count; v++) {
        const base = index[v] * itemSize;
        for (let c = 0; c < itemSize; c++) array[to++] = src[base + c];
      }
    } else if (length === src.length) array.set(src, at);
    else for (let j = 0; j < length; j++) array[at + j] = src[j];
  }
  if (full) {
    stats.copied += count;
    page.begin = Math.min(page.begin, start);
    page.end = Math.max(page.end, start + count);
  }
  page.first = Math.min(page.first, start);
  page.last = Math.max(page.last, start + count);
  slot.position = from.position.version;
  slot.owner = from.coverOwner.version;
  slot.count = count;
  return true;
}

function send(groups, output, table, camera, depth, stats) {
  let row = 0;
  for (let i = 0; i < groups.length; i++) {
    const { list, mesh, first } = groups[i];
    if (!list.length) continue;
    first.value = row;
    if (!depth && list.length > 1) list.sort(byDepth);
    mesh._multiDrawCount = list.length;
    for (let k = 0; k < list.length; k++) {
      const { object, slot, count } = list[k];
      mesh._multiDrawStarts[k] = slot.start;
      mesh._multiDrawCounts[k] = count;
      writePose(table, row++, camera, object);
    }
    output.push(mesh);
    if (depth) stats.shadeGroups++;
    else stats.groups++;
    list.length = 0;
  }
  if (row) table.needsUpdate = true;
  return output;
}

/** 로딩에서 확보한 외벽·단면·골조만 다룬다. 칸을 돌려줘도 원본 메시와 도형은 그 자리에 남는다. */
export function pieceDraws(root, camera, forms, image, shade) {
  const layouts = new Map(), colors = [], shadows = [], mainWarm = [], shadowWarm = [];
  const stats = { main: 0, groups: 0, cores: 0, shadow: 0, shadeGroups: 0, copied: 0, missed: 0 };
  for (const page of forms) {
    const { kind, geometry, faces, caster } = page;
    layouts.set(kind, page);
    page.fields = Object.entries(geometry.attributes).map(([name, attribute]) => ({ name, attribute, range: { start: 0, count: 0 } }));
    page.room = geometry.attributes.position.count;
    page.begin = page.first = Infinity;
    page.end = page.last = page.next = 0;
    page.generation = 1;
    page.materials = new Map();
    for (const face of faces) {
      face.kind = kind;
      page.materials.set(face.source, face);
      mainWarm.push(preparePass(face, image));
      colors.push(face);
    }
    if (caster) {
      page.depth = { mesh: caster };
      shadowWarm.push(preparePass(page.depth, shade));
      shadows.push(page.depth);
    }
  }
  const known = [], seats = new Map(), locations = new Map();
  root.traverse(object => {
    const shape = object.geometry;
    if (!object.isMesh || !shape.userData.cutSlot || !shape.attributes.coverOwner) return;
    const kind = shape.index ? 'core' : shape.userData.kind;
    if (kind === 'core' && (shape.type !== 'BoxGeometry' || shape.index.count !== 36 || shape.parameters.width !== 1 || shape.parameters.height !== 1 || shape.parameters.depth !== 1)) return;
    const page = layouts.get(kind);
    if (!page) return;
    if (!locations.has(shape)) locations.set(shape, { generation: 0 });
    known.push({ object, shape, page, slot: locations.get(shape), z: 0, count: 0 });
  });
  const pool = known.length && new ReusePool(known.length, i => known[i]);
  for (let i = 0; i < known.length; i++) {
    const seat = pool.dequeue();
    seats.set(seat.object, seat);
  }

  function select(flat, view, depth, output, table, groups) {
    clip.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    frustum.setFromProjectionMatrix(clip, view.coordinateSystem, view.reversedDepth);
    const limit = table.image.height;
    let used = 0;
    output.length = 0;
    for (let i = 0; i < flat.length; i++) {
      const object = flat[i];
      const seat = object.geometry?.userData.cutSlot && seats.get(object);
      if (seat && object.layers.test(view.layers) && !object.children.length && !object.renderOrder &&
          object.geometry === seat.shape && object.material.visible && !object.material.transparent && !object.material.wireframe &&
          !seat.shape.drawRange.start && (depth || object.receiveShadow === (seat.page.kind !== 'core'))) {
        if (object.frustumCulled && !object.intersectsFrustum(frustum)) continue;
        const { shape, page, slot } = seat, face = depth ? page.depth : page.materials.get(object.material);
        const count = Math.min(shape.drawRange.count, shape.index ? shape.index.count : shape.attributes.position.count);
        if (count && face && used < limit && (depth || object.matrixWorld.determinantAffine() >= 0) && store(page, slot, shape, count, stats)) {
          if (!depth) {
            center.copy(shape.boundingSphere.center).applyMatrix4(object.matrixWorld).applyMatrix4(clip);
            seat.z = view.reversedDepth ? -center.z : center.z;
            if (page.kind === 'core') stats.cores++;
          }
          seat.count = count;
          face.list.push(seat);
          used++;
          continue;
        }
        if (!depth && count) stats.missed++;
      }
      output.push(object);
    }
    for (let i = 0; i < forms.length; i++) update(forms[i]);
    if (depth) stats.shadow = used;
    else stats.main = used;
    return send(groups, output, table, view, depth, stats);
  }

  const visible = [], casting = [];
  return {
    enabled: true, stats, mainWarm, shadowWarm,
    main(flat) {
      stats.groups = stats.cores = stats.shadow = stats.shadeGroups = stats.copied = stats.missed = 0;
      // 넘친 장에서는 원본이 그린다. 앞 장의 그림자까지 끝난 다음에만 처음부터 채운다.
      for (let i = 0; i < forms.length; i++) {
        const page = forms[i];
        if (page.renew) { page.renew = false; page.next = 0; page.generation++; }
      }
      return select(flat, camera, false, visible, image, colors);
    },
    shadow(flat, sun) { return select(flat, sun, true, casting, shade, shadows); },
    dispose() { if (pool) pool.clear(); },
  };
}
