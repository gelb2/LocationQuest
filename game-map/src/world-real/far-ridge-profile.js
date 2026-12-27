// 정본: [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 먼 산줄기의 윤곽을 높이 자료에서 구한다. 작업 스레드(far-ridge-worker.js)와 페이지가 함께 쓰므로 아무것도 가져오지 않는다.

/** 걸음은 눈에서 잰 거리의 이만큼이다. 4km에서 20m, 20km에서 100m다. */
const stride = 1 / 200;

/** 높이 자료의 땅(m). `heights` 는 0.1m 단위의 정수이고 `edge` 칸 안쪽부터 자료의 끝까지 평지로 낮춘다. 셰이더의 farRidgeGround 와 같은 식이다. */
export function ridgeGround({ heights, size, pitch, west, north, edge, sink }, x, z) {
  const across = (x - west) / pitch, down = (z - north) / pitch, last = size - 1;
  const rim = Math.min(across, down, last - across, last - down) / edge;
  if (rim <= 0) return -sink;
  const column = Math.floor(across), row = Math.floor(down), u = across - column, v = down - row, at = row * size + column;
  const flat = rim >= 1 ? 1 : rim * rim * (3 - 2 * rim);
  return ((heights[at] * (1 - u) + heights[at + 1] * u) * (1 - v) + (heights[at + size] * (1 - u) + heights[at + size + 1] * u) * v) * .1 * flat - sink;
}

/** 눈 `[x, y, z]` 의 둘레 `width` 방위에서 거리의 겹(`bounds` 의 이웃한 두 거리)마다 가장 높이 보이는 곳을 `out` 에 적는다.
 * 한 칸은 실수 넷이다: 올려다보는 기울기, 거리, 땅의 방향(x, z). 방위는 동쪽(x)에서 남쪽(z)으로 돈다. */
export function ridgeProfile(out, land, [x, y, z], { width, bounds }) {
  const { pitch } = land;
  for (let layer = 0, at = 0; layer < bounds.length - 1; layer++) for (let column = 0; column < width; column++, at += 4) {
    const angle = column / width * Math.PI * 2, dx = Math.cos(angle), dz = Math.sin(angle);
    let top = -Infinity, away = bounds[layer];
    for (let r = bounds[layer]; r < bounds[layer + 1]; r += r * stride) {
      const slope = (ridgeGround(land, x + dx * r, z + dz * r) - y) / r;
      if (slope > top) { top = slope; away = r; }
    }
    const px = x + dx * away, pz = z + dz * away;
    const nx = ridgeGround(land, px - pitch, pz) - ridgeGround(land, px + pitch, pz), nz = ridgeGround(land, px, pz - pitch) - ridgeGround(land, px, pz + pitch), long = Math.hypot(nx, 2 * pitch, nz);
    out[at] = top; out[at + 1] = away; out[at + 2] = nx / long; out[at + 3] = nz / long;
  }
  return out;
}
