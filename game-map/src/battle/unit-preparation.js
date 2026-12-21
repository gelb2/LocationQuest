// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
import { field } from '../../../game-mode/src/field/hook.js';
import { fleet } from '../../../game-mode/src/enemies/units/index.js';
import { waveRoster } from './waves.js';

/** 지도 조각을 읽는 동안 첫 무리의 그림과 지오메트리를 만든다. */
export function prepareUnits(start) {
  const sizes = matchMedia('(pointer: coarse)').matches ? [608, 192] : [1120, 320];
  const crew = Array.from({ length: 3 }, () => new Worker(new URL('./unit-worker.js', import.meta.url), { type: 'module' }));
  const wave = start?.wave || 1;
  const first = waveRoster(fleet, start?.seed ?? field.seed, wave), queues = crew.map(() => Promise.resolve());
  function build(lane, spec) {
    const worker = crew[lane];
    return queues[lane] = queues[lane].then(() => new Promise((resolve, reject) => {
      worker.onerror = error => reject(new Error(error.message));
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data);
      worker.postMessage({ spec, sizes });
    }));
  }
  const models = new Map();
  for (const [i, { spec }] of first[0].entries()) {
    const pending = build(i % crew.length, spec);
    pending.catch(() => {});
    models.set(spec.id, pending);
  }
  return {
    first, wave,
    sizes,
    model(spec) { return models.get(spec.id) ?? build(0, spec); },
    settle() { for (const worker of crew.slice(1)) worker.terminate(); },
    dispose() { for (const worker of crew) worker.terminate(); },
  };
}
