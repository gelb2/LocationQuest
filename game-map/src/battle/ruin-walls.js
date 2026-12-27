// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 남은 벽은 건물마다 다른 모양이다. 지을 때만 버텍스를 쓰고, 시야·거리·궤도가 바꾼 삼각형의 색인만 갈아 끼운다.
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { castLayer, unitLayer } from '../shared/unit-layers.js';

// 한 칸은 창 16칸이다. 절단 작업 자리(work.js)의 버텍스 147,456개를 한 번에 모두 담는다.
// 한 창의 양쪽 반을 펼친 12개는 궤도 판정에 남기고, 그림은 겹치는 모서리를 합친 6개만 쓴다.
const room = 16 * 12, slots = 768;
export const wallIndices = room * slots;
const corner = [0, 1, 2, 5, 8, 11];
const left = [0, 1, 2, 0, 2, 3], right = [3, 2, 4, 3, 4, 5];
// 윗선은 왼쪽·가운데·오른쪽을 모두 남긴다. 가운데 윗점과 양쪽 아래를 이으면 움푹 팬 곳도 메우지 않는다.
const distant = [0, 1, 2, 0, 2, 5, 5, 2, 4];
const finish = ['skin', 'tint', 'trim'];
const simpleAt = 120, fullAt = 100;
/** 옅어질 수 있는 곳에 걸치지 않은 칸을 따로 묶어 다른 재질로 그리게 한다. `touches(상자)` 와 `solid(재질)` 은 재는 도구(cheat/gate/cover-skip.js)가 채우고, 비어 있으면 모두 원래 재질이다. */
export const parting = { touches: undefined, solid: undefined };

/** 화면 밖에서 여러 번 고쳐도, 아직 올리지 않은 구간을 버리지 않는다. */
function changed(attribute, start, end) {
  const ranges = attribute.updateRanges, range = attribute.range;
  if (ranges.length) { end = Math.max(end, range.start + range.count); start = Math.min(start, range.start); }
  else ranges.push(range);
  range.start = start;
  range.count = end - start;
  attribute.needsUpdate = true;
}

/** 첫 버텍스는 건물 원점에서 잰 값으로 갈고(crumble-grind), 그림에 쓸 버텍스는 세계 좌표로 적는다. */
function write(slot, source, from, count, b, target) {
  const { position, normal, uv, rim } = source, local = slot.geometry.attributes.position.array;
  const p = target.position.array, n = target.normal.array, u = target.uv.array, r = target.rim.array;
  slot.geometry.drawRange.count = count;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0, k = from * 3; i < count * 3; i += 3, k += 3) {
    local[i] = position[k] - b.x; local[i + 1] = position[k + 1] - b.baseY; local[i + 2] = position[k + 2] - b.z;
  }
  for (let i = from, to = slot.first; i < from + count; i += 12) {
    for (let j = 0; j < 6; j++, to++) {
      const v = i + corner[j], k = v * 3, x = position[k], y = position[k + 1], z = position[k + 2];
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
      p[to * 3] = x; p[to * 3 + 1] = y; p[to * 3 + 2] = z;
      u[to * 2] = uv[v * 2]; u[to * 2 + 1] = uv[v * 2 + 1];
      for (let c = 0; c < 3; c++) {
        n[to * 4 + c] = Math.round(normal[k + c] * 127);
        r[to * 3 + c] = rim[k + c];
      }
      for (const name of finish) for (let c = 0; c < 4; c++) target[name].array[to * 4 + c] = source[name]?.[v * 4 + c] ?? 0;
    }
  }
  slot.box[0] = x0; slot.box[1] = z0; slot.box[2] = x1; slot.box[3] = z1;
  slot.bounds.min.set(x0, y0, z0); slot.bounds.max.set(x1, y1, z1);
  slot.bounds.getBoundingSphere(slot.ball);
  for (const name in target) {
    if (name === 'coverOwner') continue;
    const attr = target[name];
    changed(attr, slot.first * attr.itemSize, (slot.first + count / 2) * attr.itemSize);
  }
}

function append(index, at, start, order) {
  for (let i = 0; i < order.length; i++) index[at++] = start + order[i];
  return at;
}
function include(slot, index, at, simple) {
  const { attributes, drawRange } = slot.geometry, local = attributes.position.array;
  for (let i = 0, start = slot.first; i < drawRange.count * 3; i += 36, start += 6) {
    const a = local[i + 1] !== -1e4, b = local[i + 19] !== -1e4;
    if (simple && a && b) at = append(index, at, start, distant);
    else {
      if (a) at = append(index, at, start, left);
      if (b) at = append(index, at, start, right);
    }
  }
  return at;
}

/** 장면에는 화면용 메쉬 하나와 깊이용 메쉬 하나를 건다. 같은 위치 버퍼를 읽되 색인과 그릴 범위는 서로 덮지 않는다. */
export function ruinWalls(front, shadow, inReach, boundsOf) {
  const styles = front.material.map((material, materialIndex) => ({ material, parts: [], group: { materialIndex, start: 0, count: 3 }, rest: { materialIndex: materialIndex + front.material.length, start: 0, count: 0 } }));
  const byMaterial = new Map(styles.map(style => [style.material, style]));
  const local = new Float32Array(wallIndices * 3);
  const shape = front.geometry, depth = shadow.geometry;
  let warm = true, dirty = true, shade = true, lost = false;
  const change = () => { dirty = shade = lost = true; };
  const pool = new ReusePool(slots, i => {
    const position = { array: local.subarray(i * room * 3, (i + 1) * room * 3), addUpdateRange: change, needsUpdate: false };
    const geometry = { attributes: { position }, drawRange: { count: 0 }, userData: { room } };
    return { geometry, first: i * room / 2, ...boundsOf(), box: [0, 0, 0, 0], material: null, owner: null, shown: false, simple: false, apart: false };
  });
  for (const attr of [...Object.values(shape.attributes), shape.index, depth.index]) attr.range = { start: 0, count: 0 };
  depth.setAttribute('position', shape.attributes.position);
  // 로딩 첫 장에 모든 재질과 두 색인 버퍼를 올린다. 세 모서리가 모두 0번인 삼각형은 보이지 않는다.
  for (const style of styles) shape.groups.push(style.group);
  shape.setDrawRange(0, 3);
  depth.setDrawRange(0, 3);
  front.name = 'Ruin walls';
  shadow.name = 'Ruin wall shadows';
  front.receiveShadow = true;
  front.layers.set(unitLayer);
  shadow.layers.set(unitLayer);
  shadow.userData.shadowOnly = true;

  front.intersectsFrustum = frustum => {
    if (warm) return true;
    const plane = frustum.planes[5], { touches, solid } = parting;
    for (const style of styles) for (const slot of style.parts) {
      const shown = frustum.intersectsBox(slot.bounds) && inReach(slot.box);
      const simple = shown && plane.distanceToPoint(slot.ball.center) - slot.ball.radius > (slot.simple ? fullAt : simpleAt);
      const { min, max } = slot.bounds, apart = Boolean(shown && touches && !touches(min.x, min.y, min.z, max.x, max.y, max.z));
      if (slot.shown !== shown || slot.simple !== simple || slot.apart !== apart) dirty = true;
      slot.shown = shown;
      slot.simple = simple;
      slot.apart = apart;
    }
    if (solid) for (const { material, rest } of styles) if (dirty || rest.count) front.material[rest.materialIndex] = solid(material);
    if (!dirty) return shape.drawRange.count > 0;
    dirty = false;
    let at = 0;
    shape.groups.length = 0;
    for (const { group, rest, parts } of styles) for (const part of [group, rest]) {
      part.start = at;
      for (const slot of parts) if (slot.shown && slot.apart === (part === rest)) at = include(slot, shape.index.array, at, slot.simple);
      part.count = at - part.start;
      if (part.count) shape.groups.push(part);
    }
    shape.setDrawRange(0, at);
    if (at) changed(shape.index, 0, at);
    return at > 0;
  };
  shadow.intersectsFrustum = frustum => {
    if (warm) return true;
    let at = 0;
    for (const style of styles) for (const slot of style.parts) if (frustum.intersectsBox(slot.bounds)) at = include(slot, depth.index.array, at, false);
    depth.setDrawRange(0, at);
    if (at) changed(depth.index, 0, at);
    return at > 0;
  };
  function release(owner) {
    while (owner.cuts.length) {
      const slot = owner.cuts.pop(), { parts } = byMaterial.get(slot.material);
      const at = parts.indexOf(slot);
      parts[at] = parts[parts.length - 1];
      parts.pop();
      slot.owner = slot.material = null;
      pool.release(slot);
      change();
    }
  }
  return {
    front, shadow, release,
    slotsFor: count => Math.ceil(count / room),
    spare: () => slots - pool.active,
    counts: () => pool.counts(),
    put(b, owner, source, material) {
      const { parts } = byMaterial.get(material);
      if (this.slotsFor(source.count) > this.spare()) throw new RangeError('남은 벽을 놓을 자리가 부족합니다');
      for (let start = 0; start < source.count; start += room) {
        const slot = pool.dequeue();
        slot.material = material;
        slot.owner = owner;
        slot.simple = slot.shown = slot.apart = false;
        write(slot, source, source.first + start, Math.min(room, source.count - start), b, shape.attributes);
        parts.push(slot);
        owner.cuts.push(slot);
      }
      dirty = shade = true;
    },
    opened() {
      warm = false;
      shadow.layers.set(castLayer);
      front.visible = shadow.visible = pool.active > 0;
      dirty = shade = true;
    },
    sync(shadows) {
      if (warm || !shade) return;
      shade = false;
      // Three.js는 재질별 그리기 순서를 정할 때 이 중심점을 읽는다.
      const sphere = shape.boundingSphere.makeEmpty();
      for (const style of styles) for (const slot of style.parts) sphere.union(slot.ball);
      front.visible = shadow.visible = pool.active > 0;
      if (lost) { shadows?.owe(); lost = false; }
      if (shadow.visible) shadows?.rest(shadow);
    },
    dispose() {
      for (const { parts } of styles) while (parts.length) release(parts[0].owner);
      shape.dispose();
      depth.dispose();
    },
  };
}
