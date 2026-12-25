// 두 무리의 세로 면이 1cm 안으로 나란히 겹치는 곳을 찾는다. 겹친 면은 프레임마다 번갈아 그려져 얼룩이 진다.
const flat = .01, least = .02;

/** 메쉬들의 세로 삼각형: 위에서 본 면의 방향, 꼭짓점, 높이의 범위. */
function upright(meshes) {
  const out = [];
  for (const { geometry } of meshes) {
    const { position } = geometry.attributes, index = geometry.index, count = index ? index.count : position.count, at = i => index ? index.getX(i) : i;
    for (let i = 0; i < count; i += 3) {
      const p = [0, 1, 2].map(k => { const j = at(i + k); return [position.getX(j), position.getY(j), position.getZ(j)]; });
      const u = p[1].map((v, k) => v - p[0][k]), v = p[2].map((w, k) => w - p[0][k]);
      const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], size = Math.hypot(nx, ny, nz);
      if (size < 1e-6 || Math.abs(ny) > size * .01) continue;
      const long = Math.hypot(nx, nz), x = nx / long, z = nz / long, ys = p.map(q => q[1]);
      out.push({ x, z, p, low: Math.min(...ys), high: Math.max(...ys) });
    }
  }
  return out;
}

/** `walls` 와 `others` 가 겹치는 자리의 목록. 폭과 높이가 2cm 넘게 겹치는 것만 센다. */
export function sharedFaces(walls, others) {
  const found = [], faces = upright(walls);
  for (const b of upright(others)) for (const a of faces) {
    if (Math.abs(a.x * b.x + a.z * b.z) < .9998) continue;
    // 방향이 조금 다른 면을 멀리 있는 원점에서 재면 몇 미터씩 어긋난다. 벽의 꼭짓점에서 벽의 방향으로 잰다.
    const [ox, , oz] = a.p[0], along = q => (q[2] - oz) * a.x - (q[0] - ox) * a.z;
    if (b.p.some(q => Math.abs((q[0] - ox) * a.x + (q[2] - oz) * a.z) > flat)) continue;
    const mine = a.p.map(along), its = b.p.map(along), wide = Math.min(Math.max(...mine), Math.max(...its)) - Math.max(Math.min(...mine), Math.min(...its));
    const tall = Math.min(a.high, b.high) - Math.max(a.low, b.low);
    if (wide > least && tall > least) found.push([+wide.toFixed(2), +tall.toFixed(2)]);
  }
  return found;
}
