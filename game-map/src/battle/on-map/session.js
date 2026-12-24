// 정본: [지도 전투](../../../../game-mode/README.md#지도-전투)
/** 만든 전투와 지금 켠 전투를 혼자 들고 있는다. 만든 전투는 하나이고, 탐색으로 돌아가도 놓지 않는다. */
export function battleSession({ renderer, world, tiles, models, prepare, signal, lifetime, light, flight }) {
  let now, prepared;
  return {
    /** 지금 지도에 켠 전투. 탐색과 비행에는 없다. */
    get now() { return now; },
    /** 로딩에서 만들어 둔 전투. */
    get prepared() { return prepared; },
    async make(start) {
      const { openBattle } = await import('../index.js');
      const units = await models();
      return openBattle({ renderer, world, sun: world.sun, tiles, start, models: units, prepare, signal, initialLight: light.above(), flight: Boolean(flight.now) });
    },
    keep(session) { lifetime.defer(() => session.destroy()); prepared = session; },
    enter() { return now = prepared; },
    /** 전투를 끄고 치운다. 만든 것은 다음 투입에 다시 쓴다. */
    leave() { now.dispose(); now = undefined; },
  };
}
