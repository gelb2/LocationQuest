// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
// 페이지가 받는 파일의 도착을 한곳에서 센다. 로딩 화면은 이것으로 느린 통신과 멈춘 통신을 가른다.
const listeners = new Set();
let waiting = 0;

/** 무엇이든 조금이라도 왔을 때 부른다. */
export function arrived() { for (const listener of listeners) listener(); }
export function onArrival(listener) { listeners.add(listener); return () => listeners.delete(listener); }
/** 받고 있는 파일이 있는지. */
export const awaited = () => waiting > 0;
/** 받기 시작한 파일 하나를 센다. 돌려준 함수를 부르면 그만 센다. */
export function expect() {
  let open = true;
  waiting++;
  return () => { if (open) { open = false; waiting--; } };
}
/** 받는 약속이 끝날 때까지 센다. 받아냈으면 온 것으로 친다. */
export async function expecting(work) {
  const done = expect();
  try {
    const value = await work;
    arrived();
    return value;
  } finally { done(); }
}

/** 받고 있는 파일이 있는데 `limit` 동안 아무것도 오지 않으면 `tell(true)`, 다시 오면 `tell(false)` 다. 요청은 끊지 않는다.
 * 짧은 걸음으로 세어 주 스레드가 오래 막힌 동안은 한 걸음이다. 숨긴 탭에서는 세지 않는다. 돌려준 함수를 부르면 그만둔다. */
export function watchQuiet(tell, { limit = 10_000, step = 250, page = document, every = setInterval, stop = clearInterval } = {}) {
  let quiet = 0, told = false;
  const leave = onArrival(() => { quiet = 0; });
  const id = every(() => {
    if (page.hidden) return;
    quiet = waiting ? quiet + step : 0;
    if (quiet >= limit !== told) tell(told = !told);
  }, step);
  return () => { leave(); stop(id); };
}
