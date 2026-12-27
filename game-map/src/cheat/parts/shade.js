// 정본: [그림자를 다시 그린 장](../../../../design/BATTLE-CANON.md#기여도-분해)
// 한 바퀴의 장을 둘로 나눈다. 서 있는 것의 그림자를 통째로 다시 그린 장과 나머지 장이다. 셈만 있고 게임을 부르지 않는다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:shade');

/** 다시 그린 장의 일이 WebGL 스레드와 그래픽 칩에서 끝날 때까지 더 보는 장과, 견줄 앞의 장. */
export const tail = 2, lead = 6;
const mean = list => list.length ? list.reduce((sum, n) => sum + n, 0) / list.length : null, cent = n => n === null ? null : Math.round(n * 100) / 100;

/**
 * `taken` 은 meter.js 의 배열, `left` 는 바퀴가 떠난 때(meter 와 같은 시계)다. `calls`, `triangles` 는 나머지 장의 평균이고 그림자 맵을 그리는 동안 부른 수만 센다.
 * `whole` 의 한 줄은 이어서 다시 그린 장들이다. `most` 는 그 가운데 가장 많은 수, `before`~`from` 은 바로 앞의 여섯 장, `from`~`to` 는 다시 그린 장과 뒤의 두 장이다(떠난 때부터의 ms).
 * `cpu` 는 앞의 여섯 장보다 한 장에 더 든 메인 계산이다. 앞의 여섯 장에 다른 다시 그린 장의 일이 섞였거나 앞뒤의 장이 모자라면 `before` 가 없고, 시간은 견주지 않고 수만 센다.
 */
export function shadeOf({ size, gaps, busies, redrawn, shades, shadeTriangles, started }, left) {
  const plain = [], whole = [], times = [started - left];
  for (let i = 0; i < size; i++) times.push(times[i] + gaps[i]);
  for (let i = 0; i < size;) {
    if (!redrawn[i]) { plain.push(i++); continue; }
    let end = i;
    while (end < size && redrawn[end]) end++;
    const own = Array.from({ length: end - i }, (_, k) => i + k), from = i - lead, to = end + tail;
    const clean = from >= 0 && to <= size && !redrawn.subarray(Math.max(0, from - tail), i).some(Boolean) && !redrawn.subarray(end, to).some(Boolean);
    const most = list => own.reduce((all, k) => Math.max(all, list[k]), 0);
    whole.push({ run: own.length, calls: most(shades), triangles: most(shadeTriangles), ...clean && { before: cent(times[from]), from: cent(times[i]), to: cent(times[to]), cpu: cent(mean(own.map(k => busies[k])) - mean(Array.from(busies.subarray(from, i)))) } });
    i = end;
  }
  return { frames: size, redrawn: size - plain.length, calls: cent(mean(plain.map(i => shades[i]))), triangles: cent(mean(plain.map(i => shadeTriangles[i]))), whole };
}
