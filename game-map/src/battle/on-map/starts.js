// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
import { Vector3 } from 'three';
import { startQueue } from '../start-preparation.js';

/** 작전 화면에서 고른 출발지를 투입할 때 할 준비까지 마쳐 둔다. 다른 곳을 고르거나 작전 화면을 닫으면 그만둔다. */
export function battleStarts({ world, tiles, lifetime, signal, prepare, gate, cameras, flight, session, spots, warmth, rebuilt }) {
  const wish = new Vector3(), queue = startQueue(build);
  let ear;
  signal?.addEventListener('abort', queue.stop, { once: true });
  lifetime.defer(queue.stop);

  /** 비행하는 동안 내려앉을 네 조각이 다 준비될 때까지 기다린다. */
  async function landed(until, ids, progress) {
    for (;;) {
      until.throwIfAborted();
      const built = ids.map(id => world.flightReady(id, true)).filter(tile => tile?.flightWarmed);
      progress(built.length / ids.length);
      if (built.length === ids.length) {
        for (const tile of built) await session.prepared.prepareMiniMap(tile);
        return;
      }
      // 비행 순환은 다가가는 조각 하나만 다시 받는다. 아직 못 지은 조각에 차례로 다가간다.
      const [x, z] = world.frame.middle(ids.find(id => !built.some(tile => tile.id === id)));
      world.approach({ x, z });
      await new Promise(resolve => setTimeout(resolve, 32));
    }
  }
  async function build(until, start, ids, tell) {
    const step = () => ear?.(), progress = part => { tell(part); ear?.(part); };
    // 작전 화면부터 연 지도는 전투를 만들기 전에 전차가 설 땅을 먼저 짓는다.
    if (!tiles.deferOpening && !session.prepared) await warmth.load(start, undefined, step);
    until.throwIfAborted();
    if (!flight.now) {
      // 작전 화면 아래에서 고른 상태의 조각을 먼저 짓는다. 가림 없이 연 지도에는 파괴 흔적을 적용하지 않는다.
      if (warmth.covered() && session.recall(start.fresh)) rebuilt();
      await world.prepareBattle(start.at, progress, until, warmth.covered);
      until.throwIfAborted();
      if (!session.prepared) await warmth.load(start, undefined, step);
      until.throwIfAborted();
      session.prepared.position(start, cameras.state);
      await warmth.staged(step, until);
      return;
    }
    await landed(until, ids, progress);
    until.throwIfAborted();
    world.approach(wish);
    await world.prepareBattleDetails(wish, prepare);
    until.throwIfAborted();
    const { prepared } = session;
    await world.prepareBattlePlans(prepared.camera, prepared.target, prepare, undefined, wish);
  }
  return {
    /** 고른 자리를 짓기 시작한다. 다 지으면 끝나고, 지은 몫을 `progress` 로 알린다. */
    preview(at, progress = () => {}, fresh = false) {
      if (!tiles.battleReady || flight.landing || gate.closed) return;
      const spot = spots.point(at, wish), ids = flight.aim(spot), start = { at: [spot.x, spot.z], yaw: Math.PI, fresh };
      if (!tiles.deferOpening && !session.prepared) warmth.load(start).catch(() => {});
      return queue.begin(start, ids, progress);
    },
    /** 투입이 미리 짓던 일을 이어받는다. 기다리는 동안 나아간 몫을 `heard` 로 듣는다. 같은 출발지의 준비를 이어받았으면 참을 돌려준다. */
    async take(start, heard) {
      ear = heard;
      try {
        const kept = await queue.take(start);
        if (kept) return true;
        if (flight.now) flight.dropAim();
        else world.releaseBattleView();
        return false;
      } finally { ear = undefined; }
    },
    clear() {
      queue.stop();
      if (!flight.now && !session.now) world.releaseBattleView();
      flight.dropAim();
    },
  };
}
