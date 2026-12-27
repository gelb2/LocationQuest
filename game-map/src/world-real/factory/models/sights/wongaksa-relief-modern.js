// 정본: [원각사지 십층석탑](../../../../../../design/landmarks/MODERN-CANON.md#원각사지-십층석탑)
// 첫 세 층의 두 기둥에서 용의 몸이 휘감는 띠, 그 사이에 앉은 상의 머리와 어깨, 무릎의 높낮이.
export function relief(m, f, w, y, h, light, stone, shade) {
  const p = (u, height, d) => [w * u, y + h * height, d];
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const u = .92, a = .224 + j * .072;
      const d = (t, b, depth) => p(s * (u + t), a + b, depth);
      for (const k of [-1, 1]) {
        const lo = d(.087 * k, .022 + .022 * k, .009);
        const hi = d(.087 * k, .046 + .022 * k, .009);
        m.sheet(f, [lo, hi, d(0, .05, .071), d(0, .02, .071)], stone, [k * s, .01, 1]);
      }
    }
    const ring = [[0, .211], [.34, .266], [.41, .429], [.29, .539], [0, .591]];
    for (let j = 1; j < ring.length; j++) {
      const [a, b] = ring[j - 1], [c, d] = ring[j];
      m.sheet(f, [p(0, .421, .014), p(s * a, b, .013), p(s * c, d, .013)], shade);
      m.sheet(f, [p(s * a, b, .03), p(s * c, d, .03), p(s * c * 1.1, d + .016, .018), p(s * a * 1.1, b + .016, .018)], stone);
    }
  }
  let prev;
  for (const [b, r, d, finish] of [
    [.22, .28, .017], [.275, .347, .108, stone], [.307, .19, .067, light],
    [.38, .219, .076, stone], [.433, .185, .084, stone], [.455, .061, .055, light],
    [.492, .086, .092, stone], [.536, .074, .084, stone], [.552, .032, .046, light], [.563, .012, .019, stone],
  ]) {
    const row = [p(-r, b, .008), p(0, b, d), p(r, b, .008)];
    if (prev) for (let j = 0; j < 2; j++) m.sheet(f, [prev[j], prev[j + 1], row[j + 1], row[j]], finish);
    prev = row;
  }
}
