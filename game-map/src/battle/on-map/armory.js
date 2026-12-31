// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { Vector3 } from 'three';

/** 출격 전 작전 화면에서 여는 무장고. 그동안은 준비한 전투의 전차를 그린다. */
export function armoryOnMap({ world, tiles, prepare, reduced, gate, flight, warm, veil, session, spots, warmth }) {
  const spot = new Vector3();
  let view;
  const over = { frame(now) {
    const { camera, target, view: seen, drawn } = view;
    view.armory.frame(now);
    world.update(now * .001, camera, reduced, target, false, seen);
    // 전투와 같이 최신 자세를 옮기고 합친 모형의 원본은 그리기 목록에서 뺀다.
    drawn.begin();
    try { world.film.render(world.scene, camera, 0, target); }
    finally { drawn.end(); }
  } };
  async function ready(cover) {
    const start = { at: [spot.x, spot.z], yaw: Math.PI };
    try {
      if (tiles?.deferOpening) await world.prepareBattle(start.at, () => {});
      if (flight.now && !session.prepared) world.reserveLandingView(spot);
      if (!session.prepared) {
        // 로딩 막이 덮은 동안에는 지도를 그리지 않는다.
        if (cover) veil(true);
        try { await warmth.load(start, cover); } finally { veil(false); }
      }
      if (flight.now) await warm.landingView(spot, flight.now.camera);
      else if (!tiles?.deferOpening) await world.prepareBattle(start.at, () => {});
      session.prepared.position(start);
      await world.prepareBattleDetails(session.prepared.view.tank, prepare);
    } finally { cover?.close(); }
    return session.prepared;
  }
  return {
    /** 지도 대신 그릴 것. 무장고를 닫으면 없다. */
    get over() { return view && over; },
    /** 전투를 아직 만들지 않았으면 출격 때 만드는 것을 먼저 만들어 같은 것을 쓴다. 닫을 때 끝난다. `signal` 이 끝나면 준비하던 무장고는 열지 않고 연 무장고는 닫는다. */
    async open(at, cover, signal) {
      if (gate.closed || session.now) return;
      spots.point(at, spot);
      const shown = await ready(cover);
      if (signal?.aborted) return;
      const shut = () => shown.armory.shut();
      shown.previewLights(true);
      view = shown;
      signal?.addEventListener('abort', shut, { once: true });
      try { await shown.armory.open({ tabs: true }); }
      finally {
        signal?.removeEventListener('abort', shut);
        view = undefined;
        shown.previewLights(false);
        world.approach(flight.aimed ?? spot);
        gate.mark();
      }
    },
  };
}
