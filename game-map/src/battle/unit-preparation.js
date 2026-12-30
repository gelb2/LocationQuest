// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
import { field } from '../../../game-mode/src/field/hook.js';
import { fleet } from '../../../game-mode/src/enemies/units/index.js';
import { waveRoster } from './waves.js';
import { sizes as pictureSizes, touch } from '../world-real/picture-size.js';
import { modelDelivery, modelQueue, whileLoading, workerLanes } from './loading.js';

/** 지도 조각을 읽는 동안 첫 무리의 그림과 지오메트리를 만든다. 작업자가 모형 하나를 보낼 때마다 `arrived`를 부른다. */
export function prepareUnits(start, renderer, arrived) {
  // 터치 기기는 한 번에 하나씩 만든다. 셋이 함께 만들면 로딩 중 탭 메모리가 1GB 넘게 치솟는다.
  const sizes = pictureSizes.unit;
  // 터치 기기의 그림은 작업 스레드가 ASTC 4×4 로 담아 보낸다.
  const compress = Boolean(touch && renderer?.extensions.has('WEBGL_compressed_texture_astc'));
  const crew = [], stop = new AbortController();
  const wave = start?.wave || 1, first = waveRoster(fleet, start?.seed ?? field.seed, wave);
  const models = new Map();
  // 작업자가 하나인 터치 기기는 미리 쌓아 두는 모형 수를 2개로 제한해 작업자 대기 간격을 없애면서도 버퍼 피크를 낮춘다.
  const queued = touch ? 2 : 3;
  function dispose() {
    stop.abort();
    for (const worker of crew.splice(0)) worker.terminate();
    models.clear();
  }
  function open() {
    stop.signal.throwIfAborted();
    const worker = new Worker(new URL('./unit-worker.js', import.meta.url), { type: 'module' });
    crew.push(worker);
    return worker;
  }
  const lanes = workerLanes(touch ? 1 : 3, open);

  const build = modelQueue(lanes, stop.signal, async (lane, spec) => {
    const worker = await whileLoading(() => Promise.resolve(lane), stop.signal);
    try {
      return await whileLoading(() => new Promise((resolve, reject) => {
        worker.onerror = error => reject(new Error(error.message));
        worker.onmessageerror = () => reject(new Error('모형을 읽을 수 없습니다. ' + spec.id));
        worker.onmessage = ({ data }) => data.ready ? undefined : data.error ? reject(new Error(data.error)) : (resolve(modelDelivery(data, stop.signal)), arrived?.());
        worker.postMessage({ spec, sizes, compress });
      }), stop.signal);
    } finally {
      worker.onmessage = worker.onmessageerror = worker.onerror = null;
    }
  });
  function reserve(spec) {
    if (models.has(spec.id)) return;
    const pending = build(spec);
    pending.catch(() => {});
    models.set(spec.id, pending);
  }
  for (const { spec } of first[0]) {
    if (touch && models.size >= queued) break;
    reserve(spec);
  }
  return {
    first, wave,
    sizes, lanes: lanes.length,
    ahead(entries) {
      for (const { spec } of entries) {
        if (models.size >= queued) break;
        reserve(spec);
      }
    },
    model(spec) {
      stop.signal.throwIfAborted();
      const pending = models.get(spec.id);
      models.delete(spec.id);
      return pending ?? build(spec);
    },
    dispose,
  };
}
