// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { arrived, expect, onArrival } from '../../../game-mode/src/arrivals.js';

/** 아무 자료도 오지 않은 채 기다리는 시간(ms). 첫 응답을 기다릴 때와 본문을 받는 도중을 따로 센다. */
export const patience = { answer: 20_000, body: 10_000 };

const stalled = () => new DOMException('지도 자료의 전송이 멈췄습니다.', 'TimeoutError');

/** `fetch` 와 같게 부른다. 전송이 멈추면 끊고 `TimeoutError` 로 실패한다. 다시 받는 일은 부른 쪽이 한다.
 * 페이지의 모든 받기가 마지막으로 자료가 온 때를 함께 센다. 느린 통신에서는 앞 파일이 회선을 다 써 뒤 파일의 첫 응답이 늦는다. 무엇이든 오고 있으면 어느 것도 끊지 않는다. */
export function steadyFetch({ limits = patience, fetcher = (url, options) => fetch(url, options), now = () => performance.now() } = {}) {
  let moved = -Infinity;
  onArrival(() => { moved = now(); });
  return async function steady(url, options = {}) {
    const { signal } = options, stop = new AbortController(), cancel = () => stop.abort(signal.reason);
    signal?.throwIfAborted();
    signal?.addEventListener('abort', cancel, { once: true });
    const done = expect();
    let timer, since = now(), limit = limits.answer, late = false;
    const close = () => { done(); clearTimeout(timer); signal?.removeEventListener('abort', cancel); };
    function watch(wait) {
      const due = now() + wait;
      timer = setTimeout(() => {
        // 앱을 내렸다 돌아오거나 화면이 오래 멈추면 시계만 한꺼번에 간다. 그때부터 다시 센다.
        if (now() - due > 1000) since = now();
        const left = Math.max(since, moved) + limit - now();
        if (left > 0) return watch(left);
        late = true;
        stop.abort(stalled());
        close();
      }, wait);
    }
    const progress = () => { since = now(); arrived(); };
    // Safari는 끊은 까닭 대신 AbortError를 준다.
    const reason = error => late ? stalled() : error;
    watch(limit);
    let response;
    try { response = await fetcher(url, { ...options, signal: stop.signal }); } catch (error) { close(); throw reason(error); }
    progress();
    if (!response.ok || !response.body) { close(); return response; }
    limit = limits.body;
    clearTimeout(timer);
    watch(limit);
    const reader = response.body.getReader();
    return new Response(new ReadableStream({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          progress();
          if (done) { close(); controller.close(); } else controller.enqueue(value);
        } catch (error) { close(); controller.error(reason(error)); }
      },
      cancel(why) { close(); return reader.cancel(why); },
    }), { status: response.status, headers: response.headers });
  };
}

/** 지도의 조각과 구역 자료가 함께 쓴다. 조각을 받느라 회선이 바쁘면 구역 자료의 응답이 늦어도 끊지 않는다. */
export const mapFetch = steadyFetch();
