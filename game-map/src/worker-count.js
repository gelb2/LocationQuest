// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
const live = new WeakSet();
let workers = 0;

export function trackWorker(worker) {
  if (!live.has(worker)) { live.add(worker); workers++; }
  return worker;
}

export function stopWorker(worker) {
  if (!worker) return;
  if (live.delete(worker)) workers--;
  worker.terminate();
}

export const workerCount = () => workers;
