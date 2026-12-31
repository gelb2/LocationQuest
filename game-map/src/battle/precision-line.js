// 정본: [수동 전술 지정 타격](../../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// 정밀공습이 긁을 직선을 고른다. 난수를 쓰지 않고, 적 목록의 차례가 달라도 같은 자리와 같은 적이면 답이 같다.

/** 폭은 적 전차의 판정(반지름 3.5m) 한 대, 길이는 4m씩 띄운 네 대다. `reach` 는 누른 자리에서 적을 찾는 거리(m)다. */
export const band = { width: 7, long: 4 * 7 + 3 * 4, reach: 45 };
/** 한 번에 견주는 적의 수. 더 많으면 누른 자리에서 가까운 적부터 담는다. */
const most = 32;
/** 전차 한 대를 다른 지상 차량 몇 대보다 앞세우는 값. */
const heavyWeight = 100;
const slack = 1e-6;

export const groundUnit = e => Boolean(e?.alive && (e.kind === 'heavy' || e.kind === 'light') && !e.isJet && !e.escort);

/** (x, z)가 직선의 네모 안에 드는지. `line` 은 가운데(x, z)와 단위 방향(dx, dz)이다. */
export const across = (line, x, z) => (x - line.x) * -line.dz + (z - line.z) * line.dx;
export const along = (line, x, z) => (x - line.x) * line.dx + (z - line.z) * line.dz;
export const inBand = (line, x, z) => Math.abs(across(line, x, z)) <= band.width / 2 + slack && Math.abs(along(line, x, z)) <= band.long / 2 + slack;

/** 셈에 쓰는 자리는 로딩 때 한 번 만든다. 돌려주는 함수는 고른 직선을 `out` 에 적고, 그 안에 드는 적의 수를 준다.
 * 전차가 많은 직선, 전차 수가 같으면 다른 지상 차량까지 많은 직선, 그것도 같으면 가운데가 누른 자리에 가까운 직선이다.
 * 둘레에 적이 없으면 누른 자리를 지나는 직선이고 방향은 `from`(내 전차)에서 누른 자리 쪽이다. */
export function linePicker() {
  const xs = new Float64Array(most), zs = new Float64Array(most), gaps = new Float64Array(most), weights = new Float64Array(most);
  const s = new Float64Array(most), t = new Float64Array(most), order = new Uint8Array(most);
  const best = { weight: 0, gap: 0, x: 0, z: 0, dx: 0, dz: 1 };
  let count = 0, tapX = 0, tapZ = 0;

  /** 누른 자리에서 가까운 차례로 끼운다. 거리가 같으면 x, z 의 차례다. */
  function add(x, z, weight) {
    const gap = (x - tapX) ** 2 + (z - tapZ) ** 2;
    if (!(gap <= band.reach ** 2)) return;
    let i = count;
    while (i > 0 && (gaps[i - 1] > gap || gaps[i - 1] === gap && (xs[i - 1] > x || xs[i - 1] === x && (zs[i - 1] > z || zs[i - 1] === z && weights[i - 1] < weight)))) i--;
    if (i >= most) return;
    if (count < most) count++;
    for (let k = count - 1; k > i; k--) { xs[k] = xs[k - 1]; zs[k] = zs[k - 1]; gaps[k] = gaps[k - 1]; weights[k] = weights[k - 1]; }
    xs[i] = x; zs[i] = z; gaps[i] = gap; weights[i] = weight;
  }
  /** 한 방향에서 네모를 놓을 수 있는 자리를 모두 본다. 가장 좋은 네모는 옆 변에 적 하나가 닿게 밀 수 있다. `more` 면 더 많이 담을 때만 바꾼다. */
  function tryWay(dx, dz, more) {
    for (let i = 0; i < count; i++) {
      s[i] = (xs[i] - tapX) * dx + (zs[i] - tapZ) * dz;
      t[i] = (zs[i] - tapZ) * dx - (xs[i] - tapX) * dz;
      let k = i;
      for (; k > 0 && s[order[k - 1]] > s[i]; k--) order[k] = order[k - 1];
      order[k] = i;
    }
    for (let edge = 0; edge < count; edge++) {
      const low = t[edge] - slack, high = t[edge] + band.width + slack;
      let weight = 0, first = 0;
      for (let last = 0; last < count; last++) {
        const at = order[last];
        if (t[at] < low || t[at] > high) continue;
        weight += weights[at];
        for (; s[at] - s[order[first]] > band.long + slack; first++) { const old = order[first]; if (t[old] >= low && t[old] <= high) weight -= weights[old]; }
        if (weight < best.weight || more && weight === best.weight) continue;
        // 담은 적의 한가운데로 옮긴다. 담은 수는 줄지 않는다.
        let left = Infinity, right = -Infinity, near = Infinity;
        for (let k = first; k <= last; k++) { const each = order[k], side = t[each]; if (side >= low && side <= high) { left = Math.min(left, side); right = Math.max(right, side); near = Math.min(near, s[each]); } }
        const ahead = (near + s[at]) / 2, side = (left + right) / 2, gap = ahead * ahead + side * side;
        if (weight === best.weight && gap >= best.gap - slack) continue;
        best.weight = weight; best.gap = gap; best.dx = dx; best.dz = dz;
        best.x = tapX + dx * ahead - dz * side; best.z = tapZ + dz * ahead + dx * side;
      }
    }
  }
  /** 두 적을 잇는 방향에서 각의 사인·코사인만큼 돌린 방향. */
  const turn = (ux, uz, sin, cos) => tryWay(ux * cos - uz * sin, uz * cos + ux * sin, true);

  return function pick(point, enemies, from, out) {
    tapX = point.x; tapZ = point.z; count = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (groundUnit(e)) add(e.root.position.x, e.root.position.z, e.kind === 'heavy' ? heavyWeight : 1);
    }
    best.weight = 0; best.gap = Infinity; best.x = tapX; best.z = tapZ;
    const wayX = tapX - (from?.x ?? tapX), wayZ = tapZ - (from?.z ?? tapZ), far = Math.hypot(wayX, wayZ);
    best.dx = far > .5 ? wayX / far : 0; best.dz = far > .5 ? wayZ / far : 1;
    const plainX = best.dx, plainZ = best.dz;
    // 먼저 두 적을 잇는 방향을 본다. 줄지어 선 편대를 그 줄대로 긁는다.
    for (let i = 0; i < count; i++) for (let k = i + 1; k < count; k++) {
      const x = xs[k] - xs[i], z = zs[k] - zs[i], d = Math.hypot(x, z);
      if (d > .01) tryWay(x / d, z / d, false);
    }
    // 두 적이 네모의 마주 보는 변에 닿는 방향까지 보면 가장 많이 담는 직선을 놓치지 않는다.
    for (let i = 0; i < count; i++) for (let k = i + 1; k < count; k++) {
      const x = xs[k] - xs[i], z = zs[k] - zs[i], d = Math.hypot(x, z);
      if (d <= .01) continue;
      const ux = x / d, uz = z / d;
      if (d >= band.width) { const sin = band.width / d, cos = Math.sqrt(1 - sin * sin); turn(ux, uz, sin, cos); turn(ux, uz, -sin, cos); }
      if (d >= band.long) { const cos = band.long / d, sin = Math.sqrt(1 - cos * cos); turn(ux, uz, sin, cos); turn(ux, uz, -sin, cos); }
    }
    // 한 대뿐이면 누른 자리와 그 적을 함께 지난다. 바로 위를 눌렀으면 내 전차에서 본 방향이다.
    if (count && !best.weight) {
      const x = xs[0] - tapX, z = zs[0] - tapZ, d = Math.hypot(x, z);
      if (d > 1) tryWay(x / d, z / d, false); else tryWay(plainX, plainZ, false);
    }
    out.x = best.x; out.z = best.z; out.dx = best.dx; out.dz = best.dz;
    let held = 0;
    for (let i = 0; i < count; i++) if (inBand(out, xs[i], zs[i])) held++;
    return held;
  };
}
