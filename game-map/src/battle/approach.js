// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
// 도로 끝에서 전차까지의 길. 전차 자리에서 바깥으로 1m 칸을 넓혀 가고, 닿은 칸의 적은 되짚어 전차까지 온다.
import { clearAt } from './detour.js';

const side = 320, half = side / 2, cells = side * side, start = half * side + half;
const most = 120;           // 한 틱에 넓히는 칸 수
const margins = [1.5, .4];  // 건물에서 띄우는 거리. 넓은 길로 닿지 못할 때만 좁은 틈을 쓴다
const drift = 10;           // 전차가 이만큼 옮겨 가면 새 자리에서 다시 넓힌다
const short = 8;            // 전차 앞에서 멈추는 거리
const again = 5;            // 닿지 못한 적이 다시 찾기까지의 시간(초). 그동안 건물이 무너졌을 수 있다
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** 찾은 칸은 모든 적이 나눠 쓴다. */
export function createApproach(terrain, playerPosition, clock, tick) {
  // 되짚을 칸의 번호. -2 는 아직 보지 않은 칸, -3 은 막힌 칸, -1 은 전차의 칸이다.
  const back = new Int32Array(cells), queue = new Int32Array(cells);
  let head = 0, tail = 0, west = 0, north = 0, high = 0, margin = 0, begun = -99, worked = -1, x = Infinity, z = Infinity;
  function begin(k) {
    const p = playerPosition();
    margin = k; begun = clock(); x = p.x; z = p.z; high = p.y;
    west = x - half; north = z - half;
    back.fill(-2);
    head = tail = 0;
    queue[tail++] = start; back[start] = -1;
  }
  function widen() {
    if (worked === tick()) return;
    worked = tick();
    for (let n = 0; n < most && head < tail; n++) {
      const at = queue[head++], i = at % side, j = (at - i) / side;
      for (let s = 0; s < 8; s++) {
        const a = i + steps[s][0], b = j + steps[s][1], next = b * side + a;
        if (a < 0 || b < 0 || a >= side || b >= side || back[next] !== -2) continue;
        // 비스듬히 갈 때는 양옆도 비어야 모서리를 스치지 않는다.
        if (s > 3 && (back[j * side + a] === -3 || back[b * side + i] === -3)) continue;
        if (!clearAt(terrain, west + a, north + b, high, false, margins[margin])) { back[next] = -3; continue; }
        back[next] = at; queue[tail++] = next;
      }
    }
  }
  /** 적이 선 칸이나 바로 옆 칸 가운데 이미 닿은 칸. */
  function reached(p) {
    const i = Math.round(p.x - west), j = Math.round(p.z - north);
    for (let r = 0; r < 3; r++) for (let b = j - r; b <= j + r; b++) for (let a = i - r; a <= i + r; a++) {
      if (a >= 0 && b >= 0 && a < side && b < side && back[b * side + a] > -2) return b * side + a;
    }
    return -1;
  }
  /**
   * `p` 에서 전차까지의 길을 `path` 에 적는다. `path` 의 점은 다시 쓴다.
   * 길을 적었으면 참, 아직 넓히는 중이면 undefined, 닿을 길이 없으면 거짓이다.
   */
  return function approach(p, path) {
    if (Math.hypot(playerPosition().x - p.x, playerPosition().z - p.z) < short + 4) return false;
    if (Math.hypot(playerPosition().x - x, playerPosition().z - z) > drift) begin(0);
    let at = reached(p);
    if (at < 0) {
      if (head === tail) {
        if (margin + 1 < margins.length) begin(margin + 1);
        else if (clock() - begun > again) begin(0);
        else return false;
      }
      widen();
      at = reached(p);
      if (at < 0) return head < tail || margin + 1 < margins.length ? undefined : false;
    }
    let count = 0;
    for (let n = 0; at >= 0; at = back[at], n++) {
      if (n % 2) continue; // 도로의 길과 같은 2m 간격이다
      const px = west + at % side, pz = north + Math.floor(at / side);
      if (Math.hypot(px - x, pz - z) < short) break;
      const point = path[count] ??= [0, 0];
      point[0] = px; point[1] = pz; count++;
    }
    path.length = count;
    return count > 0;
  };
}
