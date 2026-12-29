// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
export { whileLoading } from '../shared/while-loading.js';

/** 대기열에서 꺼낸 뒤에도 재질이 그림을 넘겨받기 전까지 작업자가 보낸 원본을 책임진다. */
export function modelDelivery(data, signal) {
  function close(model) {
    for (const image of Object.values(model.art)) image.close?.();
  }
  function cancel() {
    close(data);
    data = undefined;
  }
  if (signal.aborted) cancel();
  else signal.addEventListener('abort', cancel, { once: true });
  return accept => {
    signal.throwIfAborted();
    if (!data) throw new Error('이미 넘긴 모형입니다.');
    signal.removeEventListener('abort', cancel);
    const model = data;
    data = undefined;
    try { return accept(model); }
    catch (error) { close(model); throw error; }
  };
}

/** 같은 스크립트를 쓰는 작업자 `count` 개. 한꺼번에 열면 스크립트를 저마다 받으므로, 첫 작업자가 다 읽었다고 알리면(첫 소식) 나머지를 연다.
 * 그때는 브라우저가 받아 둔 파일을 쓴다. 나머지 자리는 작업자가 열릴 약속이다. */
export function workerLanes(count, open) {
  const first = open(), lanes = [first];
  if (count > 1) {
    const read = new Promise((resolve, reject) => {
      first.addEventListener('message', resolve, { once: true });
      first.addEventListener('error', ({ message }) => reject(new Error(message)), { once: true });
    });
    while (lanes.length < count) {
      const lane = read.then(open);
      lane.catch(() => {});
      lanes.push(lane);
    }
  }
  return lanes;
}

/** 터치 기기에서는 첫 무리도 하나씩 조립한다. 지금 조립하는 기종의 다음 한 벌만 작업자가 앞서 만든다. */
export async function assembleFirst(entries, models, assemble, stopped) {
  if (models.lanes !== 1) return Promise.all(entries.map(entry => assemble(entry)));
  const ready = [];
  for (const [i, entry] of entries.entries()) {
    if (stopped()) break;
    const next = entries[i + 1];
    ready.push(await assemble(entry, next && [next]));
  }
  return ready;
}

/** 먼저 끝난 작업자가 다음 모형을 받는다. 조립과 업로드가 끝날 때까지 비워 두지 않는다. */
export function modelQueue(workers, signal, load) {
  const idle = [...workers], waiting = [];
  signal.addEventListener('abort', () => {
    idle.length = 0;
    for (const { reject } of waiting.splice(0)) reject(signal.reason);
  }, { once: true });
  return async spec => {
    signal.throwIfAborted();
    const worker = idle.shift() ?? await new Promise((resolve, reject) => waiting.push({ resolve, reject }));
    signal.throwIfAborted();
    try {
      return await load(worker, spec);
    } finally {
      if (!signal.aborted) {
        if (waiting.length) waiting.shift().resolve(worker);
        else idle.push(worker);
      }
    }
  };
}
