// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { planWorkers, releasePlanBuffers, slotTextures } from './plan-textures.js';

// The four tiles nearest a close camera get a plan twice as fine, as fine as a region's near its photo points.
const slots = 4, mask = 1024, plan = 2048, reach = 200, cameraBack = 70, rest = 500, quiet = 1500;
export const planPictures = textures => [textures.texture, textures.paved, textures.plan];

/** 카메라 가까운 네 조각의 고운 평면도. 칸과 지금 그리는 일을 혼자 갖는다.
 * `near(x, z, reach)` 는 가까운 순서의 조각, `draw(tile, textures, alive)` 는 그 그림에 평면도를 그리는 약속, `send(tile, textures, use)` 는 GPU로 올린 뒤 `use` 를 부른다.
 * `letGo` 는 그림을 GPU에서 내린다. `size` 는 조각 한 변(m), `texels` 는 조각이 제 평면도에 쓰는 화소다. */
export function finePlans({ anisotropy, size, texels, near, inView, draw, send, letGo, stopped, signal }) {
  const fines = Array.from({ length: slots }, () => ({ textures: slotTextures(mask, plan, anisotropy), tile: null }));
  let refining, preparing = false;

  function show({ slot }, textures, count) {
    slot.near.texture.value = textures.texture;
    slot.near.paved.value = textures.paved;
    slot.near.plan.value = textures.plan;
    slot.near.planTexel.value = size / count;
  }
  /** Gives a tile back its own plan and frees its fine one, whose pictures leave the GPU until another tile is drawn into them. */
  function coarse(tile) {
    const fine = fines.find(each => each.tile === tile);
    if (!fine) return;
    fine.tile = null;
    planPictures(fine.textures).forEach(letGo);
    releasePlanBuffers(fine.textures);
    show(tile, tile.slot.textures, texels);
  }
  function next(camera, target, required, from) {
    const close = camera.isPerspectiveCamera ? !camera.userData?.mapHigh : camera.zoom > 2;
    const at = from ?? (camera.isPerspectiveCamera ? camera.position : target);
    // The finer plan shows within about 150 m of a close camera; tiles within 200 m of it get one.
    const want = close ? near(at.x, at.z, reach + (from ? cameraBack : 0)).slice(0, slots).filter(tile => tile?.planned) : [];
    for (const fine of fines) if (fine.tile && !want.includes(fine.tile)) coarse(fine.tile);
    // A tile out of sight keeps the plan it has and gets a fine one when the camera turns to it.
    const tile = want.find(each => (required || inView(each)) && !fines.some(fine => fine.tile === each));
    const fine = fines.find(each => !each.tile);
    if (!tile || !fine) return;
    fine.tile = tile;
    const job = draw(tile, fine.textures, () => fine.tile === tile)
      .then(drawn => {
        if (!drawn || fine.tile !== tile || tile.state === 'gone') {
          if (required) throw new Error('전투 출발지의 근거리 지면을 준비하지 못했습니다. ' + tile.id);
          return;
        }
        // The ground reads the fine plan once its pictures are on the GPU.
        send(tile, fine.textures, () => { if (fine.tile === tile) show(tile, fine.textures, plan); });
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
    coarse,
    pictures: fines.flatMap(({ textures }) => planPictures(textures)),
    release() { for (const { textures } of fines) releasePlanBuffers(textures); },
    /** The tiles nearest a close camera, or nearest where an enlarged view from above looks, get the fine plan, one at a time.
     * They wait until what stands near the eye is made (`busy`), so the two do not take memory at the same time, and until nothing has been built for a while
     * (`worked` is when the last step ended), so the memory the last steps threw away is taken back first. */
    refine(camera, target, busy, worked) {
      if (preparing || refining || busy()) return;
      if (performance.now() - worked < quiet) return;
      next(camera, target, false);
    },
    /** 전투 시작 때 시야 안팎 200m에 필요한 근거리 텍스처를 기존 슬롯에 먼저 올린다. 이미 올린 조각은 다시 받지 않는다. `arrive` 는 도착한 것을 조금 올린다.
     * 첫 화면의 로딩에서는 카메라가 아직 출발지에 없으므로 출발지 `from` 둘레를 카메라가 물러서는 만큼 넓혀 고른다.
     * 작업자의 수만큼 겹쳐 준비한다. 한 장을 올리는 동안 다른 작업자가 다음 장을 그린다. */
    async prepare(camera, target, schedule, arrive, progress = () => {}, from) {
      preparing = true;
      try {
        if (refining) await refining;
        let left = slots, failed;
        const lane = async () => {
          while (left-- > 0 && !failed) {
            signal?.throwIfAborted();
            if (stopped()) throw new DOMException('지도 준비 중단', 'AbortError');
            const { tile, job } = next(camera, target, true, from) ?? {};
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
