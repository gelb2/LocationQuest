// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)

// 을지로 전투의 표본에서 안쪽 구간을 빼고 남은 최대 색인은 99,516개였다.
export const pieceIndexSlots = 100_000;
const sourceLimit = 2 * 1024 * 1024, retained = new WeakMap();

export function pieceLayout(parts, index, lifetime) {
  if (parts.length < 2 || parts.length > 32) return undefined;
  const used = lifetime ? retained.get(lifetime) ?? 0 : 0, { array, count } = index;
  let source;
  if (array instanceof Uint16Array && used + array.byteLength <= sourceLimit) {
    source = array.slice();
    if (lifetime) retained.set(lifetime, used + source.byteLength);
  }
  const spans = parts.map(({ bone, geometry: { boundingBox: { min, max } }, start, count }) => ({
    bone, start, count,
    x: (min.x + max.x) * .5, y: (min.y + max.y) * .5, z: (min.z + max.z) * .5,
    rx: (max.x - min.x) * .5, ry: (max.y - min.y) * .5, rz: (max.z - min.z) * .5,
  }));
  return { spans, count, source };
}

/** 본 화면의 가까운 잔해가 나눠 쓰는 색인. 부품과 인스턴스는 원래 순서대로 둔다. */
export function unitPieceView({ planes }, { table, poses, anchor }, index) {
  const stride = poses.image.width * 4, slots = [], range = { start: 0, count: 0 };
  let used = 0, next = 0, first = Infinity, end = 0, eye = 0;

  // 모두 안에 들어오면 부품별 셈을 건너뛴다. 이 빠른 길은 더 그리는 쪽으로만 작용한다.
  function inside({ min, max }) {
    for (const { normal: { x, y, z }, constant } of planes) {
      if (x * (x < 0 ? max.x : min.x) + y * (y < 0 ? max.y : min.y) + z * (z < 0 ? max.z : min.z) + constant < 0) return false;
    }
    return true;
  }

  function outside({ bone, x, y, z, rx, ry, rz }, row) {
    const a = row * stride + 4 + bone * 12, b = a + 4, c = b + 4;
    const X = table[a] * x + table[a + 1] * y + table[a + 2] * z + table[a + 3] + anchor.x;
    const Y = table[b] * x + table[b + 1] * y + table[b + 2] * z + table[b + 3] + anchor.y;
    const Z = table[c] * x + table[c + 1] * y + table[c + 2] * z + table[c + 3] + anchor.z;
    const w = Math.abs(table[a]) * rx + Math.abs(table[a + 1]) * ry + Math.abs(table[a + 2]) * rz;
    const h = Math.abs(table[b]) * rx + Math.abs(table[b + 1]) * ry + Math.abs(table[b + 2]) * rz;
    const d = Math.abs(table[c]) * rx + Math.abs(table[c + 1]) * ry + Math.abs(table[c + 2]) * rz;
    // 셰이더가 읽는 단정밀도 행렬과 화면 경계 사이에 여유를 둔다.
    const pad = Math.max(.05, Math.max(eye, Math.hypot(X, Y, Z) + Math.hypot(w, h, d)) * 2 ** -18);
    for (const { normal: { x: px, y: py, z: pz }, constant } of planes) {
      const far = px * X + py * Y + pz * Z + constant + Math.abs(px) * w + Math.abs(py) * h + Math.abs(pz) * d;
      if (far < -pad) return true;
    }
    return false;
  }

  function common(spans, count, place) {
    let hidden = 0;
    for (const [i, span] of spans.entries()) {
      let at = 0;
      while (at < count && outside(span, place[at * 2])) at++;
      if (at === count) hidden |= 1 << i;
    }
    return hidden;
  }

  function pack(source, spans, hidden, count) {
    const from = next;
    if (from + count > index.array.length) return -1;
    const slot = slots[used] ??= {};
    used++;
    next += count;
    if (slot.source === source && slot.hidden === hidden && slot.from === from) return from;
    Object.assign(slot, { source, hidden, from });
    let to = from;
    for (const [i, { start, count }] of spans.entries()) {
      if (hidden & (1 << i)) continue;
      index.array.set(source.subarray(start, start + count), to);
      to += count;
    }
    first = Math.min(first, from);
    end = Math.max(end, to);
    return from;
  }

  return {
    index,
    begin(camera) {
      slots.length = used;
      used = next = end = 0;
      first = Infinity;
      eye = camera.position.length();
    },
    choose(list) {
      const { pieces: { layout, original, packed }, meshes: [mesh], count, box, place } = list;
      const { spans, source } = layout;
      mesh.geometry = original;
      const hidden = count && !inside(box) ? common(spans, count, place.array) : 0;
      if (!hidden) { original.setDrawRange(0, layout.count); return; }
      let start = Infinity, end = 0, kept = 0;
      for (const [i, span] of spans.entries()) {
        if (hidden & (1 << i)) continue;
        start = Math.min(start, span.start);
        end = span.start + span.count;
        kept += span.count;
      }
      if (kept && end - start > kept && packed) {
        const from = pack(source, spans, hidden, kept);
        if (from >= 0) { packed.setDrawRange(from, kept); mesh.geometry = packed; return; }
      }
      original.setDrawRange(kept ? start : 0, kept ? end - start : 0);
    },
    send() {
      if (end <= first) return;
      const { updateRanges } = index;
      if (updateRanges.length) {
        first = Math.min(first, range.start);
        end = Math.max(end, range.start + range.count);
      }
      range.start = first;
      range.count = end - first;
      updateRanges.length = 0;
      updateRanges.push(range);
      index.needsUpdate = true;
    },
  };
}
