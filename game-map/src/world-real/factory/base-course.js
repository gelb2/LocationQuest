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

/** 기단 위로 이만큼(m) 남지 않은 1층 창에는 창틀을 달지 않는다. */
const leastGlass = .4;
/** 기단이 1층 창의 아래쪽을 가린 건물에서 남은 유리가 시작하는 높이(바닥에서 잰 m). 가리지 않으면 0, 남은 유리가 없으면 Infinity다. 3층부터는 기단이 창턱을 넘을 수 있고, 그런 1층의 창틀은 기단 윗면에서 시작한다. */
export function glassAbove(item, rect) {
  const glass = item.pilotis || item.settings.facade.base === null ? undefined : groundGlass(item, rect);
  if (!glass) return 0;
  const top = baseTop(item.settings.facade.base?.heightM, item, rect);
  return top <= glass[0] + .1 ? 0 : glass[1] - top < leastGlass ? Infinity : top;
}

const metre = facadeGrid.width / facadeGrid.size, none = [];
/**
 * 땅에 잘리거나 묻힌 1층 창. 벽을 따라 잰 [왼쪽, 오른쪽, 다 묻혔나]의 목록이다. 기단은 잘린 창만 하나씩 막고, 창틀은 여기 든 창에 달지 않는다.
 * 창의 자리는 벽 셰이더가 칠하는 자리(facade-props.js가 창틀을 다는 자리)와 같다.
 */
export function shutWindows(shell, from, to, rect, bay, apartment, ground) {
  const glass = ground && !shell.pilotis && groundGlass(shell, rect);
  if (!glass) return none;
  const wall = wallFrame(from, to), sill = shell.baseY + glass[0] + .1, head = shell.baseY + glass[1], land = along => ground(wall.x(along, .6), wall.z(along, .6)), steps = Math.max(2, Math.ceil(wall.length / 2.4));
  let high = -Infinity;
  for (let k = 0; k <= steps; k++) high = Math.max(high, land(wall.length * k / steps));
  // 땅이 창턱에 한참 못 미치는 벽이 대부분이다. 창마다 재지 않는다.
  if (high < sill - .4) return none;
  const found = [], half = rect.width * metre * bay / 2, period = facadeGrid.width * bay;
  for (let left = 0, turn = 0; left < wall.length; left += period, turn += facadeGrid.columns) for (let column = 0; column < facadeGrid.columns; column++) {
    if (apartment && (wall.length < 9 ? (turn + column) % facadeGrid.columns !== 0 : (turn + column) % 3 === 2)) continue;
    const middle = left + (column * 25 + rect.x + rect.width / 2) * metre * bay, a = Math.max(0, middle - half), b = Math.min(wall.length, middle + half);
    if (b - a < .1) continue;
    let top = -Infinity, low = Infinity;
    for (let k = 0; k <= 4; k++) { const y = land(a + (b - a) * k / 4); top = Math.max(top, y); low = Math.min(low, y); }
    if (top > sill) found.push([a, b, low >= head]);
  }
  return found;
}

/** 잘린 창을 막는 판의 자리 [왼쪽, 오른쪽]. 0.5m 안에 이웃한 창은 판 하나로 막는다. */
export function plates(shut, length) {
  const out = [];
  for (const [a, b, buried] of shut) {
    if (buried) continue;
    const from = Math.max(0, a - .1), to = Math.min(length, b + .1);
    if (out.length && from - out.at(-1)[1] < .5) out.at(-1)[1] = to;
    else out.push([from, to]);
  }
  return out;
}
