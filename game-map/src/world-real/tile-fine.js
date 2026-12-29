// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { mapBuffers } from '../mapped/buffer-pool.js';
import { canStartFine, drawTilePlan, planWorkers, releasePlanBuffers, slotTextures } from './plan-textures.js';

// The four tiles nearest a close camera get a plan twice as fine, as fine as a region's near its photo points.
const slots = 4, mask = 1024, plan = 2048, reach = 200, cameraBack = 70, rest = 500, quiet = 1500;
export const planPictures = textures => [textures.texture, textures.paved, textures.plan];

/** 고운 그림도 원본을 다시 풀고 검증한다. 앞당긴 조각이 그사이 바뀌면 풀어 둔 배열만 반납한다. */
export function finePainter(layers, landmarks, summit) {
  return async (tile, textures, wanted, early = false) => {
    const input = await layers(tile, early);
    if (!input) return;
    const { bytes } = input;
    if (!wanted() || early && !canStartFine()) {
      for (const array of Object.values(bytes)) mapBuffers.recycle(array);
      return;
    }
    return drawTilePlan(textures, tile.data, bytes, landmarks(tile), undefined, summit(tile), undefined, false,
      () => wanted() && tile.state !== 'gone', undefined, early);
  };
}

/** 카메라 가까운 네 조각의 고운 평면도. 칸과 지금 그리는 일을 혼자 갖는다.
 * `near(x, z, reach)` 는 가까운 순서의 조각, `draw(tile, textures, alive)` 는 그 그림에 평면도를 그리는 약속, `send(tile, textures, use)` 는 GPU로 올린 뒤 `use` 를 부른다.
 * `letGo` 는 그림을 GPU에서 내린다. `size` 는 조각 한 변(m), `texels` 는 조각이 제 평면도에 쓰는 화소다. */
export function finePlans({ anisotropy, size, texels, near, inView, draw, send, letGo, stopped, signal, revision = () => 0 }) {
  const fines = Array.from({ length: slots }, () => ({ textures: slotTextures(mask, plan, anisotropy), tile: null }));
  let refining, early, preparing = false;

  function show({ slot }, textures, count) {
    slot.near.texture.value = textures.texture;
    slot.near.paved.value = textures.paved;
    slot.near.plan.value = textures.plan;
    slot.near.planTexel.value = size / count;
  }
  /** Gives a tile back its own plan and frees its fine one, whose pictures leave the GPU until another tile is drawn into them. */
  function coarse(tile) {
    if (early?.tile === tile) early.cancel();
    const fine = fines.find(each => each.tile === tile);
    if (!fine) return;
    fine.tile = null;
    planPictures(fine.textures).forEach(letGo);
    releasePlanBuffers(fine.textures);
    show(tile, tile.slot.textures, texels);
  }
  function targets(camera, target, from) {
    const close = camera.isPerspectiveCamera ? !camera.userData?.mapHigh : camera.zoom > 2;
    const at = from ?? (camera.isPerspectiveCamera ? camera.position : target);
    // The finer plan shows within about 150 m of a close camera; tiles within 200 m of it get one.
    return close ? near(at.x, at.z, reach + (from ? cameraBack : 0)).slice(0, slots).filter(tile => tile?.planned) : [];
  }
  /** 작전창에서 중심 한 장만 빈 칸에 미리 그린다. 칸의 tile은 기존 prepare 차례가 올 때까지 비워 둔다.
   * 같은 번호라도 다시 연 조각, 촬영 지점이 바뀐 지도, 그만둔 작전은 이 그림을 이어받지 않는다. */
  function first(camera, target, tile, until, chosen) {
    if (early || refining || preparing || stopped() || signal?.aborted || until.aborted || !chosen() ||
      !tile.packedLayers?.size || !tile.names || !tile.data || tile.slot.tile !== tile || tile.controller.signal.aborted ||
      fines.some(fine => fine.tile === tile) || !canStartFine()) return;
    const fine = fines.find(each => !each.tile);
    if (!fine || !targets(camera, target).includes(tile)) return;
    const { data, names, controller } = tile, places = revision();
    let finish;
    const ready = new Promise(resolve => { finish = resolve; });
    const owns = () => !stopped() && !signal?.aborted && !until.aborted && chosen() &&
      tile.slot.tile === tile && tile.controller === controller && !controller.signal.aborted && tile.state === 'built' && tile.planned;
    const current = () => early === ticket && owns() && tile.data === data && tile.names === names && revision() === places;
    function end(keep) {
      if (early !== ticket) return;
      early = undefined;
      until.removeEventListener('abort', cancel);
      controller.signal.removeEventListener('abort', cancel);
      if (!keep) releasePlanBuffers(fine.textures);
      finish(undefined);
      performance.mark(keep ? '전투 중심 평면도 인계' : '전투 중심 평면도 회수');
    }
    function cancel() { end(false); }
    async function take(redraw) {
      const drawn = await ready, keep = drawn && current();
      end(keep);
      if (!owns()) throw new DOMException('전투 출발지 변경', 'AbortError');
      return keep ? drawn : redraw();
    }
    const ticket = early = { tile, fine, cancel, take, until };
    until.addEventListener('abort', cancel, { once: true });
    controller.signal.addEventListener('abort', cancel, { once: true });
    performance.mark('전투 중심 평면도 선행');
    draw(tile, fine.textures, current, true).then(finish, () => finish(undefined));
    return ticket;
  }
  function next(camera, target, required, from, first) {
    const want = targets(camera, target, from);
    if (first && (first !== early || !want.includes(first.tile))) { first.cancel(); first = undefined; }
    for (const fine of fines) if (fine.tile && !want.includes(fine.tile)) coarse(fine.tile);
    // A tile out of sight keeps the plan it has and gets a fine one when the camera turns to it.
    const tile = first?.tile ?? want.find(each => (required || inView(each)) && !fines.some(fine => fine.tile === each));
    const fine = first?.fine ?? fines.find(each => !each.tile);
    if (!tile || !fine) return;
    fine.tile = tile;
    const drawHere = () => draw(tile, fine.textures, () => fine.tile === tile);
    const job = (first ? first.take(drawHere) : drawHere())
      .then(drawn => {
        if (first?.until.aborted) {
          if (fine.tile === tile) releasePlanBuffers(fine.textures);
          first.until.throwIfAborted();
        }
        if (!drawn || fine.tile !== tile || tile.state === 'gone') {
          if (required) throw new Error('전투 출발지의 근거리 지면을 준비하지 못했습니다. ' + tile.id);
          return;
        }
        // The ground reads the fine plan once its pictures are on the GPU.
        send(tile, fine.textures, () => {
          if (fine.tile !== tile) return;
          if (first?.until.aborted) { coarse(tile); return; }
          show(tile, fine.textures, plan);
          if (first) performance.mark('전투 중심 평면도 연결');
        });
      }).catch(error => {
        if (fine.tile === tile) fine.tile = null;
        if (required) throw error;
        if (!tile.controller.signal.aborted) console.error(error);
      });
    if (required) return { tile, job };
    refining = job;
    const done = () => { if (refining === job) refining = undefined; };
    job.then(() => setTimeout(done, rest), done);
  }

  return {
    coarse, first,
    pictures: fines.flatMap(({ textures }) => planPictures(textures)),
    release() { early?.cancel(); for (const { textures } of fines) releasePlanBuffers(textures); },
    /** The tiles nearest a close camera, or nearest where an enlarged view from above looks, get the fine plan, one at a time.
     * They wait until what stands near the eye is made (`busy`), so the two do not take memory at the same time, and until nothing has been built for a while
     * (`worked` is when the last step ended), so the memory the last steps threw away is taken back first. */
    refine(camera, target, busy, worked) {
      if (preparing || refining || early || busy()) return;
      if (performance.now() - worked < quiet) return;
      next(camera, target, false);
    },
    /** 전투 시작 때 시야 안팎 200m에 필요한 근거리 텍스처를 기존 슬롯에 먼저 올린다. 이미 올린 조각은 다시 받지 않는다. `arrive` 는 도착한 것을 조금 올린다.
     * 첫 화면의 로딩에서는 카메라가 아직 출발지에 없으므로 출발지 `from` 둘레를 카메라가 물러서는 만큼 넓혀 고른다.
     * 작업자의 수만큼 겹쳐 준비한다. 한 장을 올리는 동안 다른 작업자가 다음 장을 그린다. */
    async prepare(camera, target, schedule, arrive, progress = () => {}, from, first) {
      if (early && first !== early) early.cancel();
      preparing = true;
      try {
        if (refining) await refining;
        let left = slots, failed;
        const lane = async () => {
          while (left-- > 0 && !failed) {
            signal?.throwIfAborted();
            if (stopped()) throw new DOMException('지도 준비 중단', 'AbortError');
            const { tile, job } = next(camera, target, true, from, first) ?? {};
            first = undefined; // 한 작업자만 이어받으며 다른 장도 기존 작업자 수 안에서 준비한다.
            if (!tile) return;
            await job;
            while (tile.arriving && tile.state !== 'gone' && !stopped()) {
              signal?.throwIfAborted();
              await schedule(() => arrive());
            }
            if (tile.state === 'gone' || stopped()) throw new DOMException('전투 출발지 변경', 'AbortError');
            progress();
          }
        };
        // 한쪽이 실패해도 다른 쪽이 맡은 장을 마칠 때까지 기다린 뒤에 알린다.
        await Promise.all(Array.from({ length: planWorkers() }, lane).map(each => each.catch(error => { failed ??= { error }; })));
        if (failed) throw failed.error;
        performance.mark('전투 평면도 준비 완료', { detail: { tiles: fines.filter(fine => fine.tile).map(fine => fine.tile.id) } });
      } finally { preparing = false; }
    },
  };
}
