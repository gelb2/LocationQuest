// 정본: [도하](../../../design/BATTLE-CANON.md#도하)
export const fordDepth = 3.5;
export const fordTime = 1.5;
export const fordSpeed = .5;
export const mayFord = (wet, han, deck, manual, destination) => wet && !deck && (manual || !han && destination);
export const fordPhase = (phase, wet, dt) => Math.max(0, Math.min(1, phase + (wet ? dt : -dt) / fordTime));
export const fordBlend = phase => phase * phase * (3 - 2 * phase);

// 물결은 수면, 이동은 차체가 놓인 높이에서 상판을 찾는다.
export const fordDepthAt = (field, x, z, height) =>
  field.deckAt(x, z, height) ? -1 : field.waterDepth(x, z);

export const disturbedLife = speed => 3 + 1.55 * Math.min(1, Math.abs(speed) / 4.2);
export const dampLife = 20;
export const trackSeats = [[2.55, 2.1], [2.55, 6.4], [-2.55, 2.1], [-2.55, 6.4],
  [5.05, -4.6], [5.05, 1.3], [-5.05, -4.6], [-5.05, 1.3]];

export function fordSupport(feet, x, z, yaw, pitch, roll, at) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), across = Math.sin(roll) * Math.cos(pitch), along = -Math.sin(pitch);
  let floor = -Infinity;
  for (const [lx, lz] of feet) {
    const ground = at(x + lx * cos + lz * sin, z - lx * sin + lz * cos);
    floor = Math.max(floor, ground - across * lx - along * lz - .17);
  }
  return floor;
}
