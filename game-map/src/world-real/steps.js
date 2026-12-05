// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
/** Runs an assembly that yields between its parts to its end, and returns what it returns. */
export function drain(steps) {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}
