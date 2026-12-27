// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import { arrived, expect } from './arrivals.js';

const waits = [250, 1000, 2500];
const ahead = {}, addressOf = url => new URL(url, globalThis.location?.href ?? 'http://page.invalid/').href;
/** 로딩에서 끝까지 받아 둔 파일이라고 적는다. 이 페이지가 다시 부르면 서버에 바뀌었는지 묻지 않고 브라우저에 둔 것을 쓴다. */
export const receivedAhead = url => { ahead[addressOf(url)] = { cache: 'force-cache' }; };

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

/** 본문을 끝까지 읽는다. 조각이 올 때마다 도착을 알린다. */
async function whole(response) {
  arrived();
  const reader = response.body?.getReader?.();
  if (!reader) return response.arrayBuffer();
  const chunks = [];
  for (let part; !(part = await reader.read()).done;) { arrived(); chunks.push(part.value); }
  return chunks.length === 1 ? chunks[0] : new Blob(chunks);
}

/** `fetch`와 같게 부른다. 끊긴 전송과 5xx·429는 본문까지 다 받을 때까지 세 번 더 받고, 그래도 안 되면 파일 이름을 적어 실패한다.
 * `fetcher`가 멈춘 전송을 `TimeoutError`로 끊으면 한 번만 더 받는다. 이미 오래 기다린 뒤다. */
export async function fetchAgain(url, options = {}) {
  const done = expect();
  try { return await again(url, options); } finally { done(); }
}

async function again(url, options) {
  const { signal, fetcher = fetch, ...given } = options, rest = { ...ahead[addressOf(url)], ...given };
  for (let turn = 0, stalled = false; ; turn++) {
    signal?.throwIfAborted();
    let reason;
    try {
      const response = await fetcher(url, { ...rest, signal });
      if (response.status < 500 && response.status !== 429) {
        if (!response.ok) return response;
        return new Response(await whole(response), { status: response.status, headers: response.headers });
      }
      reason = response.status;
    } catch (error) {
      signal?.throwIfAborted();
      if (error?.name === 'AbortError' || stalled && error?.name === 'TimeoutError') throw error;
      stalled ||= error?.name === 'TimeoutError';
      reason = error;
    }
    if (turn === waits.length) throw Object.assign(new Error('파일을 받지 못했습니다. ' + url + ' ' + (reason?.message ?? reason)), { line: typeof reason !== 'number' });
    await pause(waits[turn], signal);
  }
}
