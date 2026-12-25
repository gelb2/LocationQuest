// 정본: [멈춤과 음량](../../../design/BATTLE-CANON.md#멈춤과-음량)
/** 전투 한 걸음의 시간(초)을 낸다. 0~0.05초이고, 시각이 거꾸로 가도 음수가 되지 않는다. 멈춘 동안에는 값이 없고, 다시 이어지면 멈춘 시간을 건너뛴다. */
export function frameClock() {
  let last;
  return {
    step(now, stopped) {
      const real = last === undefined ? 0 : (now - last) / 1000;
      last = now;
      return stopped ? undefined : Math.max(0, Math.min(.05, real));
    },
    reset() { last = undefined; },
  };
}
