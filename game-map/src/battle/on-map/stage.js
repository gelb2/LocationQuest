// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { Vector3 } from 'three';
import { waitWithShelf } from '../../mapped/shelf-wait.js';
import { touch } from '../../world-real/picture-size.js';
import { emptyPools } from '../../world-real/plan-textures.js';

/** 탐색이나 비행에서 전투로 들어가기 직전까지 준비한다. */
export function battleStage({ world, tiles, signal, prepare, cameras, flight, warm, veil, hold, models, session, spots, warmth, starts, rebuilt }) {
  const untilReady = waitWithShelf(tiles.shelf), place = new Vector3();
  let settleEntry = touch && tiles.deferOpening;
  /** 첫 화면의 비행을 가린 채 끝내고 전투 시점의 첫 그림을 준비한다. 도시를 가까이 당겨 보이는 연출은 없다(2026-12-27 결정). */
  async function arrive(beat, until) {
    // 하늘에서 보던 조각을 땅에서 보는 조각으로 바꾼다. 남은 도로와 소품, 평면도는 `staged` 가 마저 짓는다.
    flight.end();
    world.approach();
    await prepare(() => { until?.throwIfAborted(); warmth.stand(); });
    await warmth.staged(beat, until);
    performance.mark('서울 비행 끝');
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
      // 출발지 조각을 전투와 함께 만든다.
      world.reserveLandingView(focus);
      await warmth.load(start, cover, beat);
    }
    await warm.landingView(focus, flight.now.camera, beat);
  }
  /** `cover` 는 덮어 둔 로딩 막이다. 전투로 바뀔 때까지 지도를 그리지 않고 조각과 셰이더를 준비한다(warm.js behind). `cover.calm` 은 움직이는 로딩 화면(battle/opening)이라 한 장에 조금씩 짓는다. */
  async function to(center, progress, operation, cover) {
    const start = operation ? spots.planned(operation) : spots.site(center);
    const pose = flight.now ? undefined : cameras.state;
    // 나아가는 일이 30초 동안 없으면 멈춘 것으로 보고 끝낸다. 부른 쪽이 막을 걷고 다시 열 단추를 낸다.
    await warmth.behind(() => haltable(async (beat, until) => {
      let reached;
      const heard = at => { if (at === undefined || at !== reached) { reached = at; beat(); } };
      const kept = await starts.take(operation ? { ...start, fresh: operation.fresh } : start, heard);
      until.throwIfAborted();
      // 작전 화면에서 준비하지 못한 경우 여기서 상태를 맞춘다. 그만두면 `hideMap(false)` 가 다시 거둔다.
      const recalled = session.recall(operation?.fresh);
      if (recalled) rebuilt();
      const flown = Boolean(flight.now);
      const staged = !flown && kept && !recalled && Boolean(session.prepared);
      if (flown) await landingReady(start, cover, beat);
      else if (!staged) {
        if (!session.prepared) models()?.catch(() => {});
        await world.prepareBattle(start.at, at => { heard(at); progress(at); }, until, warmth.covered);
      }
      until.throwIfAborted();
      progress(.66);
      if (!session.prepared) await warmth.load(start, cover, beat);
      until.throwIfAborted();
      session.prepared.position(start, pose);
      if (operation) session.prepared.deploy(operation);
      if (flown) await arrive(beat, until);
      else if (staged) await world.prepareBattlePlans(session.prepared.camera, session.prepared.target, work => prepare(() => { until?.throwIfAborted(); return work(); }), beat);
      else await warmth.staged(beat, until);
      until.throwIfAborted();
      await world.settleBattle();
      if (settleEntry) {
        emptyPools();
        await world.settleMemory();
        settleEntry = false;
      }
    }), cover ? () => Boolean(cover.calm) : false);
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
