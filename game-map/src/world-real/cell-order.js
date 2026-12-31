// 정본: [묶음과 단계](../../../design/RENDERING-STRATEGY-CANON.md#묶음과-단계)
/** 이웃한 칸이 배열에서도 가깝게 놓이는 번호(모턴 순서). 보낼 구간이 짧아진다. `cx` 와 `cz` 는 원점에서 512칸 안의 칸 번호다. */
export function cellOrder(cx, cz) {
  const a = cx + 512, b = cz + 512;
  let key = 0;
  for (let bit = 0; bit < 10; bit++) key += ((a >> bit & 1) + (b >> bit & 1) * 2) * 4 ** bit;
  return key;
}
