// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
/** 길 토막이 외곽 안을 지나는지 본다. 끊긴 다리 칸과 법정동 경계에 쓴다. */
export function overRing([ax, az], [bx, bz], ring) {
  return segmentOverRing(ax, az, bx, bz, ring);
}

export function segmentOverRing(ax, az, bx, bz, ring) {
  let from = false, to = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [px, pz] = ring[j], [qx, qz] = ring[i];
    if (pz > az !== qz > az && ax < (qx - px) * (az - pz) / (qz - pz) + px) from = !from;
    if (pz > bz !== qz > bz && bx < (qx - px) * (bz - pz) / (qz - pz) + px) to = !to;
    const a = (bx - ax) * (pz - az) - (bz - az) * (px - ax), b = (bx - ax) * (qz - az) - (bz - az) * (qx - ax);
    const c = (qx - px) * (az - pz) - (qz - pz) * (ax - px), d = (qx - px) * (bz - pz) - (qz - pz) * (bx - px);
    if (a * b < 0 && c * d < 0) return true;
  }
  return from || to;
}
