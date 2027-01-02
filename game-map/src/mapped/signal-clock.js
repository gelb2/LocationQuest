// 정본: [신호와 차량](../../../design/GRAPHICS-RENDERING-CANON.md#신호와-차량)
// 신호등의 시계. 화면과 무관하며 2D·3D 지도와 교통이 같은 값을 읽는다.

/** 신호가 한 바퀴 도는 시간(초)과 초록, 노랑의 길이. 나머지는 빨강이고 두 축이 모두 빨강인 1초가 끼어 있다. */
export const cycle = 60, greenFor = 26, amberFor = 3;
export const red = 0, amber = 1, green = 2;

/** 팔이 뻗은 쪽(`toRoad`)으로 고르는 축(0 또는 1). 서로 수직인 길은 축이 다르다. */
export const axisOf = ([x, z]) => Math.abs(x) > Math.abs(z) ? 1 : 0;

/** `seconds` 에 `axis` 의 차가 보는 불. */
export function signalAt(seconds, axis) {
  const at = (((seconds + axis * cycle / 2) % cycle) + cycle) % cycle;
  return at < greenFor ? green : at < greenFor + amberFor ? amber : red;
}

const near = 45, parallel = .95, square = .25, past = Math.PI / 180;

/** `v` 의 방향을 대각선에서 1° 넘긴 `axis` 쪽으로 옮긴다. 길이는 그대로다. */
function turned([x, z], axis) {
  const length = Math.hypot(x, z), angle = Math.PI / 4 + past;
  const major = Math.cos(Math.PI / 2 - angle) * length, minor = Math.sin(Math.PI / 2 - angle) * length;
  return axis ? [(x < 0 ? -1 : 1) * major, (z < 0 ? -1 : 1) * minor] : [(x < 0 ? -1 : 1) * minor, (z < 0 ? -1 : 1) * major];
}

/** 같은 길의 신호등이 45° 선 양쪽에 갈려 서로 다른 불을 켜지 않게 `toRoad` 를 맞춘다. 바뀐 행만 새로 만들고, 바뀐 것이 없으면 받은 배열을 돌려준다. */
export function settleAxes(signals) {
  const own = signals.map((row, index) => !row.role && row.toRoad ? index : -1).filter(index => index >= 0);
  const units = own.map(index => { const [x, z] = signals[index].toRoad, length = Math.hypot(x, z) || 1; return [x / length, z / length]; });
  const close = (a, b) => { const p = signals[own[a]].point, q = signals[own[b]].point; return Math.hypot(p[0] - q[0], p[1] - q[1]) <= near; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const group = own.map(() => -1), groups = [];
  for (let first = 0; first < own.length; first++) {
    if (group[first] >= 0) continue;
    const members = [first], mean = [0, 0];
    group[first] = groups.length;
    for (let at = 0; at < members.length; at++) {
      const a = members[at], side = dot(units[a], units[first]) < 0 ? -1 : 1;
      mean[0] += units[a][0] * side; mean[1] += units[a][1] * side;
      for (let b = 0; b < own.length; b++) {
        if (group[b] < 0 && Math.abs(dot(units[a], units[b])) > parallel && close(a, b)) { group[b] = groups.length; members.push(b); }
      }
    }
    const length = Math.hypot(...mean) || 1;
    groups.push({ members, mean: [mean[0] / length, mean[1] / length] });
  }
  // 큰 무리부터 축을 정한다. 가까이에서 수직인데 같은 축이 된 작은 무리는 다른 축으로 넘긴다.
  const order = groups.map((_, i) => i).sort((a, b) => groups[b].members.length - groups[a].members.length || a - b), settled = [];
  for (const id of order) {
    const each = groups[id];
    each.axis = axisOf(each.mean);
    const against = settled.find(other => Math.abs(dot(each.mean, other.mean)) < square && each.members.some(a => other.members.some(b => close(a, b))));
    if (against) each.axis = 1 - against.axis;
    settled.push(each);
  }
  let out = signals;
  own.forEach((index, i) => {
    const row = signals[index], { axis } = groups[group[i]];
    if (axisOf(row.toRoad) === axis) return;
    if (out === signals) out = signals.slice();
    out[index] = { ...row, toRoad: turned(row.toRoad, axis) };
  });
  return out;
}
