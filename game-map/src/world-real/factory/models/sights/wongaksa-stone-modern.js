// 정본: [원각사지 십층석탑](../../../../../../design/landmarks/MODERN-CANON.md#원각사지-십층석탑)
// 마주 보는 연꽃잎 양쪽에 다른 방향으로 빛이 맺히도록 가운데를 앞으로 내민다.
export function lotus(m, f, width, y, sign, stone, trim) {
  const count = Math.round(width * 9);
  const r = width / count;
  for (let j = 0; j < count; j++) {
    const u = -width + (2 * j + 1) * r;
    const base = [u, y, .028], centre = [u, y + .057 * sign, .062], tip = [u, y + .104 * sign, .019];
    for (const s of [-1, 1]) {
      const edge = [u + r * .91 * s, y + .031 * sign, .011];
      m.sheet(f, [base, edge, centre], stone);
      m.sheet(f, [centre, edge, tip], trim, [s, .05, .73]);
    }
  }
}

// 겹처마를 한 바퀴 돌면서 모서리를 살짝 들어 올린다. 亞자 평면 안쪽에는 선을 더 늘리지 않는다.
export function cornice(m, outline, r, stepped, y, h, ext, trim, stone, shadow) {
  const sections = m.fine
    ? [[.574, 0, stone], [.623, .5, shadow], [.661, .51, trim], [.699, 1, shadow],
      [.743, 1.02, trim], [.824, .51, stone], [.986, -.43, stone]]
    : [[.575, 0, stone], [.713, 1, shadow], [.956, -.43, stone]];
  let prev, width;
  for (const [t, f, material] of sections) {
    const path = outline(r + f * ext, stepped);
    const layers = [];
    for (let i = 0; i < path.length; i++) {
      const [x, z] = path[i], [u, v] = path[(i + 1) % path.length];
      const flat = stepped && i % 3 !== 0, n = m.fine && !flat ? 6 : 1;
      for (let j = 0; j < n; j++) {
        const crest = !flat ? Math.abs(2 * j / n - 1) ** 3 : i % 3 === 1 ? 1 : 0;
        const rise = m.fine ? crest * .057 * Math.max(0, f) : 0;
        layers.push([x + (u - x) * j / n, y + h * (t + rise), z + (v - z) * j / n]);
      }
    }
    if (prev) for (let j = 0; j < layers.length; j++) {
      const k = (j + 1) % layers.length;
      const [x, , z] = prev[j], [u, , v] = prev[k], outward = [z - v, (width - f) * .54, u - x];
      m.poly([prev[j], prev[k], layers[k], layers[j]], material, outward, { eaves: y + h });
    }
    prev = layers; width = f;
  }
}

// 대리석 박공 양 옆에 용마루와 내림마루를 새긴다.
export function gable(m, f, w, y, h, ext, shade, trim) {
  const r = w * .59, lo = y + h * .785, hi = y + h * .983;
  const top = [0, hi, .44 * ext];
  const a = [-r, lo, .997 * ext], b = [r, lo, .997 * ext];
  m.sheet(f, [a, b, top], shade);
  for (const s of [-1, 1]) {
    const left = [r * s, lo, .997 * ext], right = [r * s, lo, -.018];
    const back = [0, hi, -.054];
    const band = ([u, height, away]) => [u, height + .024, away + .023];
    m.sheet(f, [left, top, band(top), band(left)], trim);
    m.sheet(f, [band(left), band(top), back, right], trim, [s, .8, .1]);
  }
}
