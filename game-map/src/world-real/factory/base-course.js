// 정본: [자료값과 표현값](../../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
// 서울 건물의 벽 아래 기단이 1층 창을 가리지 않는 높이. 설정의 높이는 비탈을 가리려고 3m까지 올라가 낮은 집의 1층을 통째로 덮는다.
import { facadeGrid, storeys } from '../../mapped/facade-grid.js';
import { wallFrame } from '../street-buildings/exterior-geometry.js';

/** 1층에 그린 창의 아래와 위. 바닥(baseY)에서 잰다. 창이 없는 벽은 undefined. */
export function groundGlass(shell, rect) {
  if (!rect) return undefined;
  const { height } = storeys(shell), up = px => (1 - px / facadeGrid.size) * 3 * height;
  return [up(84 + rect.y + rect.height), up(84 + rect.y)];
}

/** 기단의 높이. 1·2층 건물과, 기단이 벽 높이의 3분의 1을 넘는 건물은 1층 창턱 아래에 둔다. 창이 없는 벽은 1층 높이의 3분의 1이다. */
export function baseTop(heightM = .6, shell, rect) {
  const { count, height } = storeys(shell);
  if (count > 2 && heightM <= shell.heightM / 3) return heightM;
  return Math.min(heightM, height / 3, Math.max(height / 7, groundGlass(shell, rect)?.[0] ?? Infinity));
}

/** 오르막 땅이 1층 창을 자르는 벽인지. 이런 벽은 기단으로 창을 막고 창틀도 달지 않는다. */
export function buriedGlass(shell, from, to, rect, ground) {
  const glass = ground && !shell.pilotis && storeys(shell).count <= 2 && groundGlass(shell, rect);
  if (!glass) return false;
  const wall = wallFrame(from, to), steps = Math.max(2, Math.ceil(wall.length / 2.4));
  for (let k = 0; k <= steps; k++) {
    const along = wall.length * k / steps, rise = ground(wall.x(along, .6), wall.z(along, .6)) - shell.baseY;
    if (rise > glass[0] + .1 && rise < glass[1]) return true;
  }
  return false;
}
