// 정본: [전투 효과음과 불길](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
/** 뭉게구름 여덟 장. 큰 공에 작은 공을 거듭 붙여 만든 덩이를 앞에서 본 그림이다. 빨강·초록은 면의 방향, 파랑은 주름의 밝기, 투명도는 두께다. */
export const atlas = { across: 4, down: 2 };
/** `side` 는 한 장의 픽셀이다. 덩이의 자리와 흐림의 폭은 256 을 기준으로 함께 준다. */
export function billowPixels(side = 256) {
  const { across, down } = atlas, scale = side / 256, wide_ = value => Math.max(1, Math.round(value * scale)), width = side * across, data = new Uint8Array(width * side * down * 4);
  let state = 7321;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647;
  const high = new Float32Array(side * side), nx = new Float32Array(side * side), ny = new Float32Array(side * side), soft = new Float32Array(side * side);
  const blur = (from, reach) => {
    const out = new Float32Array(side * side), line = new Float32Array(side * side);
    for (let y = 0; y < side; y++) { let sum = 0; for (let x = -reach; x < side; x++) { if (x + reach < side) sum += from[y * side + x + reach]; if (x - reach > 0) sum -= from[y * side + x - reach - 1]; if (x >= 0) line[y * side + x] = sum / (reach * 2 + 1); } }
    for (let x = 0; x < side; x++) { let sum = 0; for (let y = -reach; y < side; y++) { if (y + reach < side) sum += line[(y + reach) * side + x]; if (y - reach > 0) sum -= line[(y - reach - 1) * side + x]; if (y >= 0) out[y * side + x] = sum / (reach * 2 + 1); } }
    return out;
  };
  for (let cell = 0; cell < across * down; cell++) {
    for (const each of [high, nx, ny, soft]) each.fill(0);
    const balls = [], long = .7 + random() * .6;
    const add = (x, y, z, r, lean, level) => {
      const out = Math.hypot(x, y) + r;
      if (out > .485) { const pull = (.485 - r) / Math.hypot(x, y); x *= pull; y *= pull; }
      balls.push([x, y, z, r, lean]);
      if (level < 2) for (let i = level ? 5 : 8; i > 0; i--) { const a = random() * 6.28, up = random() * .9, flat = Math.sqrt(1 - up * up), size = r * (.34 + random() * .26); add(x + Math.cos(a) * flat * r * .9, y + Math.sin(a) * flat * r * .9, z + up * r * .8, size, [Math.cos(a) * flat, Math.sin(a) * flat], level + 1); }
    };
    for (let i = 0; i < 6; i++) { const a = random() * 6.28, d = Math.sqrt(random()) * .2; add(Math.cos(a) * d * long, Math.sin(a) * d / long, random() * .08, .11 + random() * .08, [Math.cos(a) * d * 3, Math.sin(a) * d * 3], 0); }
    for (const [x, y, z, r, lean] of balls) {
      const cx = (x + .5) * side, cy = (y + .5) * side, reach = r * side;
      for (let v = Math.max(0, Math.ceil(cy - reach)); v <= Math.min(side - 1, cy + reach); v++) for (let u = Math.max(0, Math.ceil(cx - reach)); u <= Math.min(side - 1, cx + reach); u++) {
        const dx = (u - cx) / reach, dy = (v - cy) / reach, rest = 1 - dx * dx - dy * dy;
        if (rest <= 0) continue;
        const at = v * side + u, top = z + r * Math.sqrt(rest);
        if (top <= high[at]) continue;
        high[at] = top; nx[at] = dx * .62 + lean[0] * .38; ny[at] = dy * .62 + lean[1] * .38;
      }
    }
    for (let i = 0; i < soft.length; i++) soft[i] = Math.min(1, high[i] / .12);
    const thick = blur(blur(soft, wide_(5)), wide_(5)), wide = blur(high, wide_(11)), sx = blur(nx, wide_(2)), sy = blur(ny, wide_(2)), ox = cell % across * side, oy = Math.floor(cell / across) * side;
    for (let v = 0; v < side; v++) for (let u = 0; u < side; u++) {
      const at = v * side + u, to = ((oy + v) * width + ox + u) * 4, edge = Math.min(1, Math.min(u, v, side - 1 - u, side - 1 - v) / (8 * scale));
      data[to] = 127.5 + 127 * Math.max(-1, Math.min(1, sx[at])); data[to + 1] = 127.5 + 127 * Math.max(-1, Math.min(1, sy[at]));
      data[to + 2] = 255 * Math.max(.3, Math.min(1, .86 + (high[at] - wide[at]) * 5)); data[to + 3] = 255 * Math.min(1, thick[at]) * edge;
    }
  }
  return data;
}
