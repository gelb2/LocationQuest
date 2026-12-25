// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
import { Vector3 } from 'three';
import { startQueue } from '../start-preparation.js';

/** 작전 화면에서 고른 출발지를 투입할 때 할 준비까지 마쳐 둔다. 다른 곳을 고르거나 작전 화면을 닫으면 그만둔다. */
export function battleStarts({ world, tiles, lifetime, signal, prepare, gate, cameras, flight, session, spots, warmth }) {
  const wish = new Vector3(), queue = startQueue(build);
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
  async function build(until, start, ids, progress) {
    if (!session.prepared) await warmth.load(start);
    until.throwIfAborted();
    const { prepared } = session;
    if (!flight.now) {
      await world.prepareBattle(start.at, progress, until);
      until.throwIfAborted();
      prepared.position(start, cameras.state);
      await warmth.staged();
      return;
    }
    await landed(until, ids, progress);
    until.throwIfAborted();
    world.approach(wish);
    await world.prepareBattleDetails(wish, prepare);
    until.throwIfAborted();
    await world.prepareBattlePlans(prepared.camera, prepared.target, prepare, undefined, wish);
  }
  return {
    /** 고른 자리를 짓기 시작한다. 다 지으면 끝나고, 지은 몫을 `progress` 로 알린다. */
    preview(at, progress = () => {}) {
      if (!tiles.battleReady || flight.landing || gate.closed) return;
      const spot = spots.point(at, wish), ids = flight.aim(spot), start = { at: [spot.x, spot.z], yaw: Math.PI };
      if (!session.prepared) warmth.load(start).catch(() => {});
      return queue.begin(start, ids, progress);
    },
    clear() {
      queue.stop();
      if (!flight.now && !session.now) world.releaseBattleView();
      flight.dropAim();
    },
  };
}
