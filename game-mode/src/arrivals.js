// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
// 페이지가 받는 파일의 도착을 한곳에서 센다. 로딩 화면은 이것으로 느린 통신과 멈춘 통신을 가른다.
const listeners = new Set();
let waiting = 0, blind = 0;

/** 무엇이든 조금이라도 왔을 때 부른다. */
export function arrived() { for (const listener of listeners) listener(); }
export function onArrival(listener) { listeners.add(listener); return () => listeners.delete(listener); }
/** 받고 있는 파일이 있는지. */
export const awaited = () => waiting > 0;
/** 받기 시작한 파일 하나를 센다. 돌려준 함수를 부르면 그만 센다. `whole` 은 다 받기 전에는 오고 있는지 알 수 없는 것이다. */
export function expect(whole = false) {
  let open = true;
  waiting++;
  if (whole) blind++;
  return () => { if (open) { open = false; waiting--; if (whole) blind--; } };
}
/** 스크립트나 그림을 받는 약속이 끝날 때까지 센다. 받아냈으면 온 것으로 친다. */
export async function expecting(work) {
  const done = expect(true);
  try {
    const value = await work;
    arrived();
    return value;
  } finally { done(); }
}

/** 받고 있는 파일이 있는데 `limit` 동안 아무것도 오지 않으면 `tell(true)`, 다시 오면 `tell(false)` 다. 요청은 끊지 않는다.
 * 다 받아야 아는 스크립트만 남았으면 `blindLimit` 을 기다린다. 가장 큰 스크립트(압축해 579KB)는 초당 2메가비트에서 2.3초, 스크립트 전체(2.83MB)는 11.3초 걸린다.
 * 짧은 걸음으로 세어 주 스레드가 오래 막힌 동안은 한 걸음이다. 숨긴 탭에서는 세지 않는다. 돌려준 함수를 부르면 그만둔다. */
export function watchQuiet(tell, { limit = 10_000, blindLimit = 20_000, step = 250, page = document, every = setInterval, stop = clearInterval } = {}) {
  let quiet = 0, told = false;
  const leave = onArrival(() => { quiet = 0; });
  const id = every(() => {
    if (page.hidden) return;
    quiet = waiting ? quiet + step : 0;
    if (quiet >= (blind === waiting ? blindLimit : limit) !== told) tell(told = !told);
  }, step);
  return () => { leave(); stop(id); };
}
