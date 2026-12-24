// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { whileLoading } from './loading.js';

/** 탐색 지도의 로딩에서 작전 지도의 도로·동 이름·기본 경로를 준비한다. `signal` 은 지도의 수명이고, 준비한 것은 지도를 닫을 때까지 쓴다.
 * 못 받아도 탐색 지도는 연다. 빈손으로 끝나면 작전 지도를 열 때 다시 받는다. */
export async function readyOperation(prepare, signal, { page = document, report = console.error } = {}) {
  const life = new AbortController(), leave = () => life.abort(signal.reason);
  signal.addEventListener('abort', leave, { once: true });
  try {
    return await whileLoading(() => prepare(life.signal), signal, page);
  } catch (error) {
    signal.removeEventListener('abort', leave);
    // 기다림이 끝난 뒤 늦게 온 자료가 작업 스레드를 붙들지 않게 한다.
    life.abort();
    if (!signal.aborted) report(error);
  }
}
