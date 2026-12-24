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

/** 차 한 대의 도하 상태. 우리 전차와 호위전차가 같은 규칙을 쓴다. `share` 는 우리 전차에 견준 포탑 고리의 높이다. 작은 차도 고리가 수면에 걸린다. */
export const createFord = (share = 1) => ({ surface: 0, phase: 0, wet: false, ahead: 0, floor: 0, depth: fordDepth * share });
export function restFord(ford) { ford.phase = ford.ahead = 0; ford.wet = false; }
/** 물에 닿거나 잠긴 동안의 속도 배율. */
export const fordPace = ford => ford.ahead || ford.phase > 0 ? fordSpeed : 1;

function waterAt(field, x, z, y) {
  const body = field.waterBody(x, z);
  return body && !field.deckAt(x, z, y) ? body : 0;
}
/** 차체 가운데와 발밑 `feet` 가 닿은 물. 0 없음, 1 작은 강, 2 한강. */
export function waterUnder(field, feet, x, z, y, yaw) {
  if (field.deckAt(x, z, y)) return 0;
  let wet = waterAt(field, x, z, y);
  if (wet === 2) return wet;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  for (let i = 0; i < feet.length; i++) {
    const lx = feet[i][0], lz = feet[i][1];
    wet = Math.max(wet, waterAt(field, x + lx * cos + lz * sin, z - lx * sin + lz * cos, y));
    if (wet === 2) return wet;
  }
  return wet;
}
/** 자리 `p` 의 차체가 놓일 높이. `land` 는 물이 없을 때 앉을 높이다. */
export function fordHeight(field, ford, p, land, dt) {
  const wet = fordDepthAt(field, p.x, p.z, p.y) > 0;
  if (wet) {
    const surface = field.waterY(p.x, p.z);
    if (!ford.wet) ford.floor = land;
    ford.surface = surface ?? ford.surface;
  }
  ford.wet = wet;
  ford.phase = fordPhase(ford.phase, wet, dt);
  if (!ford.phase) return land;
  const blend = fordBlend(ford.phase), dry = wet ? ford.floor : land;
  return dry + (ford.surface - ford.depth - dry) * blend;
}
let bankField, bankY;
const bank = (x, z) => fordDepthAt(bankField, x, z, bankY) < 0 ? bankField.height(x, z, bankY) : -Infinity;
/** 물가의 마른 땅이나 상판이 받치는 높이. 물에 닿지 않았으면 -Infinity 다. */
export function fordHold(field, ford, seats, p, yaw, pitch, roll) {
  if (!ford.phase && !ford.ahead) return -Infinity;
  bankField = field; bankY = p.y + 1;
  return fordSupport(seats, p.x, p.z, yaw, pitch, roll, bank);
}
