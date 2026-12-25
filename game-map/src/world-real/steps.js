// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
/** Runs an assembly that yields between its parts to its end, and returns what it returns. */
export function drain(steps) {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** 다음 물건 하나가 나올 때까지 나아가 `made`에 넣는다. 만들 것이 없는 묶음은 2ms까지 한 차례에 이어서 지나간다. 다 했거나 `gone`이면 참이다. */
export function stepOn(steps, made, gone) {
  const until = performance.now() + 2;
  while (!gone()) {
    const { value, done } = steps.next();
    if (value) made.push(value);
    if (done) return true;
    if (value || performance.now() > until) return false;
  }
  return true;
}
