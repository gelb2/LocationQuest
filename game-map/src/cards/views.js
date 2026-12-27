// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 임포스터를 찍는 방향과, 지금 눈에 맞는 방향을 고르는 셈. 방향의 수(`turns`)와 높이의 수(`rises`)는 조건표(shared/draw-rules.js)의 `pictures` 에서 받는다.
// 조각의 앞은 +z, 왼쪽은 +x, 위는 +y 다.

/** 찍는 높이의 범위(도). 눈이 조각의 위로 얼마나 올라가 있는지다. 하늘의 기체는 아래에서도 본다. */
export const spans = { ground: [0, 75], air: [-35, 75] };
const round = Math.PI * 2, clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** 그림판 한 벌의 방향 목록. 칸 번호는 `높이 * turns + 방향` 이다. */
export function viewsOf({ turns, rises }, [low, high] = spans.ground) {
  const step = (high - low) / rises * Math.PI / 180;
  return Object.freeze({ turns, rises, first: low * Math.PI / 180 + step / 2, step, count: turns * rises });
}
/** 칸 `index` 를 찍는 눈의 방향을 사인과 코사인으로 준다: [방향 sin, cos, 높이 sin, cos]. */
export function aimOf({ turns, first, step }, index, out = [0, 0, 0, 0]) {
  const turn = index % turns / turns * round, rise = first + step * Math.floor(index / turns);
  out[0] = Math.sin(turn); out[1] = Math.cos(turn); out[2] = Math.sin(rise); out[3] = Math.cos(rise);
  return out;
}
/** 눈의 방향에서 그림의 오른쪽, 위, 앞(눈 쪽) 축. 셰이더(paint.js)도 같은 식을 쓴다. */
export function axesOf([sinTurn, cosTurn, sinRise, cosRise]) {
  return { right: [cosTurn, 0, -sinTurn], up: [-sinRise * sinTurn, cosRise, -sinRise * cosTurn], eye: [cosRise * sinTurn, sinRise, cosRise * cosTurn] };
}

/** 조각의 좌표에서 눈이 (x, y, z) 쪽에 있을 때 쓸 칸. */
export function pick({ turns, rises, first, step }, x, y, z) {
  const row = clamp(Math.round((Math.atan2(y, Math.hypot(x, z)) - first) / step), 0, rises - 1);
  return row * turns + (Math.round(Math.atan2(x, z) / round * turns) + turns) % turns;
}

/** 칸 `index` 가 빌려 쓰는 그림의 칸. `same`(좌우가 같은 조각)은 오른쪽을 왼쪽에서 뒤집어 쓰고, `spins`(도는 날개)는 네 방향만 찍어 돌려 쓴다. */
export function sourceOf({ turns }, { same, spins }, index) {
  const turn = index % turns, row = index - turn;
  return row + (spins ? turn % (turns / 4) : same && turn > turns / 2 ? turns - turn : turn);
}
