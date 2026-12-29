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
    bone, start, count, indices: source?.subarray(start, start + count),
    x: (min.x + max.x) * .5, y: (min.y + max.y) * .5, z: (min.z + max.z) * .5,
    rx: (max.x - min.x) * .5, ry: (max.y - min.y) * .5, rz: (max.z - min.z) * .5,
  }));
  return { spans, count, source };
}

/** 본 화면의 가까운 잔해가 나눠 쓰는 색인. 부품과 인스턴스는 원래 순서대로 둔다. */
export function unitPieceView({ planes }, { table, poses, anchor }, index) {
  const stride = poses.image.width * 4, capacity = poses.image.height * 2;
  // 한 기는 지금 단계와 앞 단계에 한 줄씩 들어간다.
  const sources = Array(capacity).fill(null), masks = new Int32Array(capacity), starts = new Int32Array(capacity);
  // 올리는 구간 한 칸을 계속 쓰고, 업로드가 끝나면 길이만 비운다.
  const range = { start: 0, count: 0 };
  index.updateRanges[0] = range;
  const uploaded = () => { range.count = 0; };
  index.clearUpdateRanges = uploaded;
  index.onUpload(uploaded);
  // 카메라 거리를 클로저에 대입할 때마다 실수 객체가 생기지 않도록 배정밀도 한 칸을 재사용한다.
  const eye = new Float64Array(1);
  let previous = 0, used = 0, next = 0, first = Infinity, end = 0;

  // 모두 안에 들어오면 부품별 셈을 건너뛴다. 이 빠른 길은 더 그리는 쪽으로만 작용한다.
  function inside({ min, max }) {
    for (let i = 0; i < planes.length; i++) {
      const plane = planes[i], { x, y, z } = plane.normal;
      if (x * (x < 0 ? max.x : min.x) + y * (y < 0 ? max.y : min.y) + z * (z < 0 ? max.z : min.z) + plane.constant < 0) return false;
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
    const pad = Math.max(.05, Math.max(eye[0], Math.hypot(X, Y, Z) + Math.hypot(w, h, d)) * 2 ** -18);
    for (let i = 0; i < planes.length; i++) {
      const plane = planes[i], { x: px, y: py, z: pz } = plane.normal;
      const far = px * X + py * Y + pz * Z + plane.constant + Math.abs(px) * w + Math.abs(py) * h + Math.abs(pz) * d;
      if (far < -pad) return true;
    }
    return false;
  }

  function common(spans, count, place) {
    let hidden = 0;
    for (let i = 0; i < spans.length; i++) {
      const span = spans[i];
      let at = 0;
      while (at < count && outside(span, place[at * 2])) at++;
      if (at === count) hidden |= 1 << i;
    }
    return hidden;
  }

  function pack(source, spans, hidden, count) {
    const from = next, target = index.array;
    if (used === capacity || from + count > target.length) return -1;
    const slot = used++;
    next += count;
    if (slot < previous && sources[slot] === source && masks[slot] === hidden && starts[slot] === from) return from;
    sources[slot] = source;
    masks[slot] = hidden;
    starts[slot] = from;
    let to = from;
    for (let i = 0; i < spans.length; i++) {
      if (hidden & (1 << i)) continue;
      const span = spans[i];
      target.set(span.indices, to);
      to += span.count;
    }
    first = Math.min(first, from);
    end = Math.max(end, to);
    return from;
  }

  return {
    index,
    begin(camera) {
      previous = used;
      used = next = end = 0;
      first = Infinity;
      eye[0] = camera.position.length();
    },
    choose(list) {
      const { layout, original, packed } = list.pieces, mesh = list.meshes[0];
      const { spans, source } = layout;
      const hidden = list.count && !inside(list.box) ? common(spans, list.count, list.place.array) : 0;
      let geometry = original, from = 0, count = layout.count;
      if (hidden) {
        let low = Infinity, high = 0, kept = 0;
        for (let i = 0; i < spans.length; i++) {
          if (hidden & (1 << i)) continue;
          const span = spans[i];
          low = Math.min(low, span.start);
          high = span.start + span.count;
          kept += span.count;
        }
        from = kept ? low : 0;
        count = kept ? high - low : 0;
        if (kept && count > kept && packed) {
          const at = pack(source, spans, hidden, kept);
          if (at >= 0) { geometry = packed; from = at; count = kept; }
        }
      }
      const draw = geometry.drawRange;
      if (draw.start !== from || draw.count !== count) geometry.setDrawRange(from, count);
      if (mesh.geometry !== geometry) mesh.geometry = geometry;
    },
    send() {
      for (let i = used; i < previous; i++) sources[i] = null;
      if (end <= first) return;
      if (range.count) {
        first = Math.min(first, range.start);
        end = Math.max(end, range.start + range.count);
      }
      range.start = first;
      range.count = end - first;
      index.needsUpdate = true;
    },
  };
}
