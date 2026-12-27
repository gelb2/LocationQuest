// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
/** 전투나 탐색을 세워 둔 채 첫 화면의 메뉴를 띄운 동안. `hover` 는 메뉴 뒤에서 보이는 지도(world-real/map/hover.js), `back` 은 탐색의 첫 그림을 준비하는 일(leave.js)이다. */
export function behindMenu({ hover, veil, back }) {
  // 메뉴 뒤에서 지도를 다시 보이려던 일의 차례. 그사이 다른 화면으로 갔으면 늦게 끝난 준비를 버린다.
  let turn = 0;
  return {
    /** 메뉴가 선 지도를 덮는 동안 전투와 탐색을 그리지 않는다. 지도와 전투는 그대로 둔다. */
    rest(on) {
      if (!on) { turn++; hover.stop(); }
      veil(on, 'home');
    },
    /** 서 있는 조각 위를 천천히 훑는다. 전투의 빛이 빠진 셰이더를 먼저 엮는다. 결산 판 뒤에서 이미 엮었으면 바로 그린다.
     * 그림자까지 선 첫 그림이 나오면 `true`, 보일 조각이 없거나 그 전에 그만두면 `false` 로 끝난다. */
    async soar() {
      const mine = ++turn;
      try { await back.stage(() => {}); } catch (error) {
        if (mine === turn) throw error;
        return false;
      }
      return mine === turn && hover.start();
    },
    /** 작전 화면을 열거나 투입하는 동안에는 아직 끝나지 않은 준비를 그만둔다. 이미 보이는 그림은 덮인 동안 멈춰 있다가 이어진다. */
    hush() {
      if (hover.now) return;
      turn++;
      back.drop();
    },
  };
}
