// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { Vector3 } from 'three';
import { waitWithShelf } from '../../mapped/shelf-wait.js';

/** 탐색이나 비행에서 전투로 들어가기 직전까지 준비한다. */
export function battleStage({ world, tiles, signal, prepare, ground, cameras, flight, light, warm, veil, hold, models, session, spots, warmth, starts }) {
  const untilReady = waitWithShelf(tiles.shelf), place = new Vector3(), above = { position: new Vector3(), fov: 48 };
  /** 하늘에서 내려앉는다. 막이 걷힌 뒤 전차 뒤 150m에서 전투 시점까지 두 번에 나눠 내려간다. */
  async function descend(start, focus) {
    const { prepared } = session;
    await world.prepareBattleDetails(prepared.view.tank, prepare);
    await world.prepareBattlePlans(prepared.camera, prepared.target, prepare);
    prepared.previewLights(true);
    await warm.hold(async () => {
      try { await world.warmBattleScene(prepared.camera, warm.output, prepare); }
      finally { prepared.previewLights(false); }
    });
    world.film.prepareBattle();
    await warm.uploads();
    above.position.set(focus.x - 160 * Math.sin(start.yaw), focus.y + 150, focus.z - 160 * Math.cos(start.yaw));
    await flight.descend(above, focus, undefined, true, light.landed.session, .8);
    await flight.descend(prepared.camera, prepared.target, 550, false, light.landed.session);
    performance.mark('서울 하강 완료');
  }
  /** 기다림이 끝나면 하던 준비도 멈추는 `untilReady`. 늦게 온 응답이 뒤에 전투를 만들지 않게 한다. */
  async function haltable(work, limit) {
    const halt = new AbortController(), until = halt.signal, leave = () => halt.abort(signal.reason);
    signal?.addEventListener('abort', leave, { once: true });
    try { return await untilReady(beat => work(beat, until), signal, document, limit); } finally {
      halt.abort();
      signal?.removeEventListener('abort', leave);
    }
  }
  async function landingReady(start, cover, beat) {
    const [x, z] = start.at, focus = flight.lock(place.set(x, 0, z));
    if (!session.prepared) {
      // 출발지 조각을 전투와 함께 만든다. 막이 걷힌 뒤 하강 앞에서 기다리는 시간이 준다.
      if (cover) world.reserveLandingView(focus);
      await warmth.behindCover(start, cover, beat);
    }
    await warm.landingView(focus, flight.now.camera, beat);
    cover?.close();
    focus.y = ground(x, z);
    return focus;
  }
  /** `cover` 는 덮어 둔 로딩 막이다. 전투로 바뀔 때까지 지도를 그리지 않고 조각과 셰이더를 준비한다(warm.js behind). */
  async function to(center, progress, operation, cover) {
    const start = operation ? spots.planned(operation) : spots.site(center);
    const pose = flight.now ? undefined : cameras.state;
    let focus;
    // 나아가는 일이 30초 동안 없으면 멈춘 것으로 보고 끝낸다. 부른 쪽이 막을 걷고 다시 열 단추를 낸다.
    await warmth.behind(() => haltable(async (beat, until) => {
      let reached;
      const heard = at => { if (at === undefined || at !== reached) { reached = at; beat(); } };
      await starts.take(start, heard);
      until.throwIfAborted();
      if (flight.now) focus = await landingReady(start, cover, beat);
      else {
        if (!session.prepared) models()?.catch(() => {});
        await world.prepareBattle(start.at, at => { heard(at); progress(at); }, until, warmth.covered);
      }
      until.throwIfAborted();
      progress(.66);
      if (!session.prepared) await warmth.load(start, cover, beat);
      until.throwIfAborted();
      session.prepared.position(start, pose);
      if (operation) session.prepared.deploy(operation);
      if (!focus) await warmth.staged(beat, until);
    }));
    if (focus) await descend(start, focus);
    progress(1);
  }
  return {
    /** 주소로 바로 연 탐색 지도도 로딩에서 전투까지 준비한다. 뒤에 투입할 때 셰이더와 모형을 새로 만들지 않는다.
     * `chosen()` 은 지도를 여는 중에 고른 작전이다. 있으면 그 출발지에서 전투를 만들고, 첫 그림과 둘레의 조각은 바로 이어지는 투입이 한 번만 준비한다. */
    async prepare(chosen = () => undefined) {
      if (session.prepared || flight.now || !tiles.battleReady) return;
      const early = chosen(), start = early ? spots.planned(early) : spots.site();
      // 로딩 막 뒤에서는 지도를 그리지 않는다. 준비하느라 늦은 프레임을 느린 기기로 세어 화질을 내리지 않게 한다.
      veil(true);
      warmth.starting = true;
      try {
        await haltable(async (progress, until) => {
          let reached;
          await world.prepareBattle(start.at, at => { if (at !== reached) { reached = at; progress(); } }, until, warmth.covered);
          performance.mark('전투 출발지 조각 준비');
          // 전투를 만드는 일은 대부분 소리와 모형을 기다린다. 그동안 첫 시야의 조각을 짓는다.
          const early = new AbortController(), stop = () => early.abort();
          until.addEventListener('abort', stop, { once: true });
          world.growBattle(start.at, early.signal).catch(console.error);
          try { await warmth.load(start, { count: progress, until }, progress); } finally { stop(); }
          until.throwIfAborted();
          performance.mark('전투 장면 준비');
          if (chosen()) return;
          await warmth.staged(progress, until);
          performance.mark('전투 첫 그림 준비');
        }, 90000);
      } finally {
        // 이어지는 투입이 쓸 조각은 붙들어 두고 지도도 그대로 가려 둔다. 투입하지 못하면 작전 화면을 닫을 때 놓는다(on-page/plan.js end).
        if (chosen()) veil(true, 'sortie'); else world.releaseBattleView();
        warmth.starting = false;
        veil(false);
      }
    },
    /** 준비하느라 늦은 프레임은 느린 기기로 세지 않는다. */
    to: (...plan) => hold(() => to(...plan)),
  };
}
