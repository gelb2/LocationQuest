// 정본: [사운드트랙 검사](../../design/BATTLE-CANON.md#음악-플레이어)
// 곡의 끝을 마지막 표본까지 본다. 화면 안에서도 부르므로 바깥 이름을 쓰지 않는다.

/**
 * 곡의 끝을 10ms씩 나눠 여운, 무음, 빠진 곳을 가른다. 크기는 모두 16비트 한 칸(1/32768)의 배수다.
 * 파일의 소리가 `floor` 칸 이상이면 여운이다. 여운 자리에서 차이가 파일 소리의 절반을 넘으면 빠진 것이다. 소리가 0이 되면 차이는 파일 소리와 같다.
 * 파일이 `floor` 칸에 못 미치면 무음이다. 무음은 없어져도 소리로는 알 수 없다. 그 길이는 `songGap` 이 잰다. 무음 자리에 다른 소리가 있으면 `stray` 에 넣는다.
 * @param {Float32Array[]} known 파일의 끝부분. 마지막 표본이 곡의 마지막 표본이다.
 * @param {Float32Array[]} played 들은 두 소리길
 * @param {number} offset `known` 의 첫 표본이 들은 소리에서 놓인 자리
 * @returns {{ reverb: number, noise: number, lost: number[], stray: number[] }} 여운이 끝나는 자리(곡의 끝에서 ms), 여운 자리의 가장 큰 차이(칸), 빠진 곳과 다른 소리가 있는 곳(곡의 끝에서 ms)
 */
export function songEnding(known, played, offset, rate, floor) {
  const count = known[0].length, slice = Math.round(rate / 100), slices = Math.floor(count / slice), lost = [], stray = [];
  let reverb = Infinity, noise = 0;
  for (let i = 0; i < slices; i++) {
    const from = count - (slices - i) * slice, before = (slices - i) * 10;
    let gone = false, other = false;
    for (const side of [0, 1]) {
      let file = 0, ear = 0, apart = 0;
      for (let k = from; k < from + slice; k++) { const x = played[side][offset + k] ?? 0, y = known[side][k]; file += y * y; ear += x * x; apart += (x - y) ** 2; }
      [file, ear, apart] = [file, ear, apart].map(sum => Math.sqrt(sum / slice) * 32768);
      if (file >= floor) { reverb = before - 10; if (apart > file / 2) gone = true; else noise = Math.max(noise, apart); } else if (ear >= 2 * floor) other = true;
    }
    if (gone) lost.push(before);
    if (other) stray.push(before);
  }
  return { reverb, noise, lost, stray };
}

/** 앞 곡의 마지막 표본과 다음 곡의 첫 표본 사이(초). 음수면 다음 곡이 그만큼 먼저 나와 앞 곡의 끝이 잘린 것이다. 끝이 무음인 곡도 잰다. */
export const songGap = (offset, count, next, rate) => (next - offset - count) / rate;
