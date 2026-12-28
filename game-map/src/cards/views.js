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
/** 고른 칸 `index` 의 이웃 가운데 눈이 더 치우친 쪽의 칸. 고른 칸에서 보이지 않는 옆면이나 윗면이 여기에 찍혀 있다. 기체는 길고 낮아 옆면이 윗면보다 많이 숨으므로 높이의 치우침은 절반으로 친다. */
export function beside({ turns, rises, first, step }, index, x, y, z) {
  const row = Math.floor(index / turns), turn = index - row * turns, flat = Math.hypot(x, z), over = (Math.atan2(y, flat) - first) / step - row, next = row + Math.sign(over);
  let aside = Math.atan2(x, z) / round * turns - turn;
  aside -= Math.round(aside / turns) * turns;
  // 높이 올려다볼수록 옆으로 돈 각은 눈에 작게 보인다.
  if (next >= 0 && next < rises && Math.abs(over) * step / 2 > Math.abs(aside) * round / turns * flat / Math.hypot(x, y, z)) return next * turns + turn;
  return row * turns + (turn + (aside < 0 ? turns - 1 : 1)) % turns;
}

/** 칸 `index` 가 빌려 쓰는 그림의 칸. `same`(좌우가 같은 조각)은 오른쪽을 왼쪽에서 뒤집어 쓰고, `spins`(도는 날개)는 네 방향만 찍어 돌려 쓴다. */
export function sourceOf({ turns }, { same, spins }, index) {
  const turn = index % turns, row = index - turn;
  return row + (spins ? turn % (turns / 4) : same && turn > turns / 2 ? turns - turn : turn);
}
