// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 손대지 않으면 10초 뒤 자동으로 출발한다. 그때까지 출발지를 다 짓지 못했으면 다 지을 때까지 작전 화면에서 기다린다.
import { argosLine } from '../copy/argos.js';
import { holdWhileHidden, operationClock } from '../operation-plan.js';

/** 다 짓기를 기다리는 가장 긴 시간(ms). 이보다 길면 출발하고, 투입이 로딩 막 뒤에서 이어 짓다가 멈췄으면 다시 열 단추를 낸다. */
const mostWait = 30000;

/** `write` 는 기록 줄에 적는 일, `stopped` 는 초읽기를 멈춘 뒤 할 일, `expire` 는 자동 출발이다.
 * `building()` 은 자동 출발이 갈 자리를 짓는 중인지, `waiting()` 은 그동안 기록 줄에 적을 일이다. */
export function departureCountdown({ write, stopped, expire, signal, building = () => false, waiting }) {
  let clock, timer, expired = false, due;
  function stop() { clock.stop(); clearInterval(timer); }
  function update() {
    const now = performance.now(), left = clock.read(now);
    if (left === undefined) { stopped(); return; }
    if (left > 0) { due = undefined; write(argosLine('awaiting', { N: left })); return; }
    due ??= now;
    if (building() && now - due < mostWait) { waiting(); return; }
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
