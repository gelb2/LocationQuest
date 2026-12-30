// 정본: [지도 전투](../../../../design/BATTLE-CANON.md)
/** 만든 전투와 지금 켠 전투를 혼자 들고 있는다. 만든 전투는 하나이고, 탐색으로 돌아가도 놓지 않는다. */
export function battleSession({ renderer, world, tiles, models, prepare, signal, lifetime, light, flight, loadBattle }) {
  // `left` 는 첫 화면으로 나가며 거둔 무너진 건물의 목록이다.
  // `lent` 는 지도에 그 목록을 적용했거나 복구를 끝내지 못했을 때만 값이 있다.
  let now, prepared, left, lent;
  /** 지도를 처음대로 돌린다. 도중에 실패하면 잔해가 남은 것으로 두어 `giveUp` 이 다시 거둔다. */
  function clear() {
    lent = 'partial';
    const { ruins, rebuilt } = prepared.mend();
    left ??= ruins;
    lent = undefined;
    return rebuilt;
  }
  return {
    /** 지금 지도에 켠 전투. 탐색과 비행에는 없다. */
    get now() { return now; },
    /** 로딩에서 만들어 둔 전투. */
    get prepared() { return prepared; },
    async make(start) {
      const { openBattle } = await loadBattle();
      const units = await models();
      return openBattle({ renderer, world, sun: world.sun, tiles, start, models: units, prepare, signal, initialLight: light.above(), flight: Boolean(flight.now) });
    },
    keep(session) { lifetime.defer(() => session.destroy()); prepared = session; },
    /** 전투를 켠다. 이때부터 무너진 건물은 지도와 전투가 들고 있다. */
    enter() { left = lent = undefined; return now = prepared; },
    /** 전투를 끄고 치운다. 만든 것은 다음 투입에 다시 쓴다. 부서진 것은 그대로 두어 재출격이 이어받는다. */
    leave() { try { now?.dispose(); } finally { now = undefined; } },
    /** 전투를 내려놓고 첫 화면으로 간다. 공용 지도를 처음대로 돌리고 무너진 건물의 목록만 따로 둔다. 다시 짓는 조각이 있으면 참이다. */
    mend: clear,
    /** 투입을 준비한다. 이어서 투입하면 떼어 둔 목록대로 다시 무너뜨린다. 처음부터면 앞서 되살린 흔적을 거두고, 다시 짓는 조각이 있는지 알린다. */
    recall(fresh) {
      if (now || !left) return false;
      if (fresh) return Boolean(lent) && clear();
      if (lent === 'applied') return false;
      if (lent) clear();
      lent = 'partial';
      prepared.recall(left);
      lent = 'applied';
      return false;
    },
    /** 준비한 투입을 그만뒀거나, 앞서 거두다 실패했다. 지도에 남은 잔해가 있으면 거두고 참을 준다. 목록은 다음 투입까지 남는다. */
    giveUp() {
      if (now || !lent) return false;
      clear();
      return true;
    },
  };
}
