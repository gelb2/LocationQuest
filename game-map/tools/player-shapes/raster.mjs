// 정본: [내 전차를 그리는 법](../../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법)
// 화면 없이 깊이 그림을 그려 화소마다 어느 삼각형이 보이는지 적는다.

export const canvasOf = (width, height) => ({ width, height, depth: new Float32Array(width * height), ids: new Int32Array(width * height) });
export function clear({ depth, ids }) { depth.fill(Infinity); ids.fill(-1); }

/** `at` 은 정점마다의 화면 자리(화소, 화소, 깊이)이고 카메라 뒤의 정점은 NaN 이다. `base` 는 첫 삼각형의 번호다. */
export function draw({ width, height, depth, ids }, at, index, base) {
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const x0 = at[a], y0 = at[a + 1], z0 = at[a + 2], x1 = at[b], y1 = at[b + 1], z1 = at[b + 2], x2 = at[c], y2 = at[c + 1], z2 = at[c + 2];
    if (Number.isNaN(z0 + z1 + z2)) continue;
    const turn = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    if (turn <= 0) continue;
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - .5)), right = Math.min(width - 1, Math.floor(Math.max(x0, x1, x2) - .5));
    const low = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - .5)), high = Math.min(height - 1, Math.floor(Math.max(y0, y1, y2) - .5));
    if (left > right || low > high) continue;
    const ax = y1 - y2, ay = x2 - x1, bx = y2 - y0, by = x0 - x2, cx = y0 - y1, cy = x1 - x0, px = left + .5, py = low + .5;
    let ra = ax * (px - x1) + ay * (py - y1), rb = bx * (px - x2) + by * (py - y2), rc = cx * (px - x0) + cy * (py - y0), rz = (ra * z0 + rb * z1 + rc * z2) / turn;
    const zx = (ax * z0 + bx * z1 + cx * z2) / turn, zy = (ay * z0 + by * z1 + cy * z2) / turn, id = base + t / 3;
    for (let y = low; y <= high; y++) {
      let u = ra, v = rb, w = rc, z = rz, to = y * width + left;
      for (let x = left; x <= right; x++, to++) {
        if (u >= 0 && v >= 0 && w >= 0 && z < depth[to]) { depth[to] = z; ids[to] = id; }
        u += ax; v += bx; w += cx; z += zx;
      }
      ra += ay; rb += by; rc += cy; rz += zy;
    }
  }
}
/** 정점을 4×4 행렬로 옮겨 화면 자리를 `out` 에 적는다. `ahead` m보다 가까운 정점은 뺀다. */
export function project(position, e, out, ahead = .3) {
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i], y = position[i + 1], z = position[i + 2], w = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (w < ahead) { out[i] = out[i + 1] = out[i + 2] = NaN; continue; }
    out[i] = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w; out[i + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w; out[i + 2] = -1 / w;
  }
  return out;
}
