// 정본: [2D 이동 중의 지도](../../../design/RENDERING-STRATEGY-CANON.md#2d-이동-중의-지도)
const roles = new Set(['primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified', 'service']);
const limit = 8192;

/** 작업 스레드에서 조각 중심 기준 미터를 보낸다. 한 줄은 점의 수와 x,z 쌍이다.
 * 줄의 일부를 건너뛰어 끊어진 길을 잇지 않는다. 폭 16m 이상은 이미 큰길 목록에 들어 있다. */
export function streetLines(roads) {
  const values = [];
  for (const road of roads) {
    if (road.source !== 'osm' || !roles.has(road.role) || road.block || road.bridge || road.tunnel || road.layer ||
        !(road.widthM > 0 && road.widthM < 16)) continue;
    for (const line of road.centerlines ?? []) {
      if (line.length < 2 || line.length * 2 + 1 + values.length > limit) continue;
      values.push(line.length);
      for (const [x, z] of line) values.push(x, z);
    }
  }
  return Float32Array.from(values);
}

/** 큰길과 같은 수평면에 놓는다. 선분이 화면을 가로지르면 양 끝이 화면 밖에 있어도 그린다. */
export function traceStreets(ctx, values, left, top, metres) {
  const right = left + ctx.canvas.width * metres, bottom = top + ctx.canvas.height * metres;
  for (let at = 0; at < values.length;) {
    const stop = at + 1 + 2 * values[at];
    let x = values[at + 1], z = values[at + 2], pen = false;
    for (at += 3; at < stop; at += 2) {
      const u = values[at], v = values[at + 1];
      if (Math.max(x, u) < left || Math.min(x, u) > right || Math.max(z, v) < top || Math.min(z, v) > bottom) pen = false;
      else {
        if (!pen) ctx.moveTo((x - left) / metres, (z - top) / metres);
        ctx.lineTo((u - left) / metres, (v - top) / metres);
        pen = true;
      }
      x = u;
      z = v;
    }
  }
}
