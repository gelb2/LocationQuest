// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 손대지 않으면 10초 뒤 자동으로 출발한다.
import { argosLine } from '../copy/argos.js';
import { holdWhileHidden, operationClock } from '../operation-plan.js';

/** `write` 는 기록 줄에 적는 일, `stopped` 는 초읽기를 멈춘 뒤 할 일, `expire` 는 자동 출발이다. */
export function departureCountdown({ write, stopped, expire, signal }) {
  let clock, timer, expired = false;
  function stop() { clock.stop(); clearInterval(timer); }
  function update() {
    const left = clock.read(performance.now());
    if (left === undefined) { stopped(); return; }
    if (left > 0) { write(argosLine('awaiting', { N: left })); return; }
    expired = true; stop();
    write(argosLine('automatic'));
    expire();
  }
  return {
    stop,
    start() {
      clock = operationClock(performance.now());
      holdWhileHidden(clock, document, signal);
      update();
      timer = setInterval(update, 100);
    },
    /** 화면을 건드리면 더 세지 않는다. */
    touched() { if (!expired) { stop(); stopped(); } },
    /** 사람이 멈춰서 더 세지 않는가. */
    quiet: () => Boolean(clock) && !expired && clock.read(performance.now()) === undefined,
    dispose() { clearInterval(timer); },
  };
}
