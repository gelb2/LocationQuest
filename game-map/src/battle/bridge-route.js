// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
// 도로망은 평면이고 한강 진입로의 상판은 공용 지도가 가진 연속 단면이다.
// 평행한 차선 사이에 놓인 길 점을 그대로 따라가면 다리 아래로 지나간다.
function overRiver(path, cursor, field) {
  let [x, z] = path[cursor], distance = 0, sample = 0;
  for (let i = cursor + 1; i < path.length && distance < 300; i++) {
    const [a, b] = path[i], length = Math.hypot(a - x, b - z);
    if (!length) continue;
    for (; sample <= distance + length && sample <= 300; sample += 24) {
      const fraction = (sample - distance) / length;
      const u = x + (a - x) * fraction, v = z + (b - z) * fraction;
      if (field.hanAt(u, v)) return true;
    }
    distance += length;
    x = a; z = b;
  }
  return false;
}

export function bridgePoint(path, cursor, vehicle, field) {
  if (cursor + 1 >= path.length) return;
  const [x, z] = path[cursor], [u, v] = path[cursor + 1];
  const length = Math.hypot(u - x, v - z);
  if (length < .5 || !overRiver(path, cursor, field)) return;
  const dx = (u - x) / length, dz = (v - z) / length;
  let best, score = Infinity;
  for (const side of [0, -14, 14]) {
    for (const span of field.cellOf(x + dz * side, z - dx * side)) {
      if (!span.isDeck || !span.lasting || !span.rows || span.state !== 'intact') continue;
      for (let i = 1; i < span.rows.length; i++) {
        const a = span.rows[i - 1], b = span.rows[i];
        const ax = (a.l[0] + a.r[0]) / 2, az = (a.l[1] + a.r[1]) / 2;
        const vx = (b.l[0] + b.r[0]) / 2 - ax, vz = (b.l[1] + b.r[1]) / 2 - az;
        const size = Math.hypot(vx, vz);
        if (size < .1) continue;
        const cosine = Math.abs(dx * vx + dz * vz) / size;
        if (cosine < .96) continue; // 가로지르는 고가와 나들목의 다른 갈래
        const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (size * size)));
        const px = ax + vx * t, pz = az + vz * t, shift = Math.hypot(px - x, pz - z);
        if (shift > 18 || Math.abs(dx * (px - x) + dz * (pz - z)) > 4) continue;
        const rise = Math.abs(a.y + (b.y - a.y) * t - vehicle.y);
        // 차도 아래에 있을 때 높은 상판으로 뛰어오르거나 그 아래로 유도하지 않는다.
        if (rise > 2 + Math.hypot(px - vehicle.x, pz - vehicle.z) * .09) continue;
        const cost = shift + rise + (1 - cosine) * 100;
        if (cost < score) { score = cost; best = [px, pz]; }
      }
    }
  }
  return best;
}

export function avoidBlock(bans, x, z, shore) {
  const near = bans.findIndex(([a, b]) => Math.hypot(x - a, z - b) < 12);
  const radius = near === -1 ? 6 : Math.min(42, bans.splice(near, 1)[0][2] * 2);
  bans.push([x, z, shore ? Math.max(24, radius) : radius]);
  if (bans.length > 4) bans.shift();
}
