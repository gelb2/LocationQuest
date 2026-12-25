// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면) · [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { waitForUploads } from '../flyover.js';

/** 비행하는 동안 내려앉을 자리의 조각을 보이지 않는 곳에 그려 준비한다. 한 번에 조각 하나만 그린다. */
export function flightTileWarmer({ renderer, world, ground, prepare, signal, gate, mode }) {
  let output, warming, settling = false;
  const done = () => { warming = undefined; };

  function tile(id, source) {
    const ready = world.flightReady(id);
    if (!ready || ready.flightWarmed) return;
    output ??= world.film.warmTarget();
    const camera = source.clone();
    camera.userData.flightPreparation = true;
    const [x, z] = ready.offset, y = ground(x, z);
    camera.position.set(x, y + world.frame.size * 2 / Math.min(1, camera.aspect), z + 1);
    camera.lookAt(x, y, z);
    camera.updateMatrixWorld();
    return warming = world.warmFlightTile(ready, camera, output, prepare).finally(done);
  }
  function part(camera) {
    output ??= world.film.warmTarget();
    return warming = world.nextFlightPart(camera, output, prepare)?.finally(done);
  }
  /** 한 자리의 조각이 다 준비될 때까지 기다린다. */
  async function place(focus, camera) {
    const id = world.approach(focus);
    for (;;) {
      signal?.throwIfAborted();
      if (gate.closed) throw new DOMException('지도 준비 중단', 'AbortError');
      if (warming) await warming;
      const ready = world.flightReady(id, true);
      if (ready?.flightWarmed) {
        await mode()?.tileReady(ready);
        break;
      }
      const warm = tile(id, camera);
      if (warm) await warm;
      else await new Promise(resolve => setTimeout(resolve, 32));
    }
  }
  async function hold(work) {
    settling = true;
    try { return await work(); } finally { settling = false; }
  }
  // Let Metal finish the submitted uploads while the map is still flying.
  const uploads = waiting => hold(() => waitForUploads(renderer.getContext(), signal, undefined, waiting));
  /** 내려앉아 보이는 조각을 모두 준비한다. 조각 하나가 될 때마다 `told` 로 알린다. */
  async function landingView(focus, camera, told) {
    const ids = world.reserveLandingView(focus);
    try {
      for (const id of ids) {
        const [x, z] = world.frame.middle(id);
        await place({ x, z }, camera);
        told?.();
      }
      world.approach(focus);
      await uploads();
      const ready = ids.filter(id => world.flightReady(id, true)?.flightWarmed);
      if (ready.length !== ids.length) throw new Error('출발지 주변 지도를 준비하지 못했습니다.');
      performance.mark('서울 출발지 준비 완료', { detail: { tiles: ready } });
    } finally { world.reserveLandingView(); }
  }
  return {
    tile, part, place, uploads, landingView,
    /** 보이지 않는 곳에 그리는 자리. */
    get output() { return output; },
    get busy() { return Boolean(warming); },
    get settling() { return settling; },
    /** 그리던 조각이 끝나기를 기다린다. */
    idle: async () => { if (warming) await warming; },
    /** `work`가 끝날 때까지 다음 조각을 만들지 않는다. */
    hold,
    dispose: () => output?.dispose(),
  };
}
