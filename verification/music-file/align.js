// 정본: [사운드트랙 검사](../../design/BATTLE-CANON.md#음악-플레이어)
// 들은 소리와 파일을 표본 한 칸보다 작은 어긋남까지 맞춘다. 화면 안에서도 부르므로 바깥 이름을 쓰지 않는다.

/**
 * 44.1kHz 곡을 48kHz 장치로 틀면 곡 가운데로 건너뛸 때마다 표본을 바꾸는 시작점이 한 칸보다 작게 달라진다. 소리는 같은데 표본 단위로만 줄을 세우면
 * 닮음이 0.974까지 내려간다(〈Twelve Minutes Remaining〉 끝 3초, 반 칸 어긋남. 2026-12-27 계산).
 * `known[from + k]` 가 `played[at + k]` 에 해당할 때, 파일을 -0.6~0.6칸 밀어 차이가 가장 작은 자리를 찾는다. 구간 전체를 한 값으로만 민다.
 * @param {Float32Array[]} known 파일을 푼 두 소리길
 * @param {Float32Array[]} played 들은 두 소리길
 * @returns {{ shift: number, known: Float32Array[] }} 민 칸 수와 그만큼 민 파일(길이 `count`)
 */
export function alignSound(known, played, from, at, count) {
  const half = 32, taps = shift => Float64Array.from({ length: 2 * half }, (_, i) => {
    const x = i - half + 1 - shift, window = .5 + .5 * Math.cos(Math.PI * x / (half + 1));
    return Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x) * window;
  });
  const read = (side, k, tap) => { let sum = 0; const first = from + k - half + 1; for (let i = 0; i < tap.length; i++) sum += (side[first + i] ?? 0) * tap[i]; return sum; };
  const apart = shift => { const tap = taps(shift); let sum = 0; for (let k = 0; k < count; k += 7) { const d = read(known[0], k, tap) - played[0][at + k]; sum += d * d; } return sum; };
  let best = 0, least = Infinity;
  const step = .1, look = shift => { const d = apart(shift); if (d < least) { least = d; best = shift; } };
  for (let i = -6; i <= 6; i++) look(i * step);
  // 차이의 제곱은 맞는 자리 둘레에서 포물선이다. 세 점으로 바닥을 찾는다.
  const before = apart(best - step), after = apart(best + step), bend = before - 2 * least + after;
  if (bend > 0) look(best + step * (before - after) / (2 * bend));
  const tap = taps(best);
  return { shift: best, known: known.map(side => Float32Array.from({ length: count }, (_, k) => read(side, k, tap))) };
}
