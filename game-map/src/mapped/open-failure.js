// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import { allowReopen } from '../shared/entry-pass.js';
import { openingFailures } from '../shared/opening-words.js';
import { isLocalApp, openPage } from './fresh-page.js';

const reloadedKey = 'lq:reloaded-release';
// Safari, Chrome, Firefox가 모듈 파일을 받지 못했을 때의 문장.
const missingModule = /Importing a module script failed|dynamically imported module|Unable to preload CSS/i;

/** 배포로 파일 이름이 바뀌어 열려 있던 페이지가 옛 파일을 찾은 실패인지. 전송이 끊긴 때도 모듈은 같은 오류를 낸다. */
export const lostFile = error => error?.status === 404 || missingModule.test(error?.message ?? '');

/** 통신이 멈추거나 끊겨 받지 못한 실패인지. `line` 은 받던 쪽이 참으로 적는다. Safari 는 모든 오류의 `line` 에 줄 번호를 적으므로 참만 센다. 뒤의 문장은 Chrome, Safari, Firefox의 것이다. */
const lostLine = error => error?.name === 'TimeoutError' || error?.line === true || error instanceof TypeError && /Failed to fetch|Load failed|NetworkError/.test(error.message);

/** 지도를 여는 모듈의 이름. Vite가 HTML을 묶으면 첫 모듈이 빌드의 진입점이다. */
export function releaseOf(page) {
  const entry = page.querySelector('script[data-map-entry][src]') ?? page.querySelector('script[type=module][src]');
  return entry?.getAttribute('src');
}

/** 같은 배포판에서는 한 번만 참이다. 새로 불러와도 실패하면 거짓이라 되풀이하지 않는다. */
export function shouldReload(error, { page = document, store = () => sessionStorage } = {}) {
  const release = releaseOf(page);
  if (!lostFile(error) || !release) return false;
  try {
    const kept = store();
    if (kept.getItem(reloadedKey) === release) return false;
    kept.setItem(reloadedKey, release);
    return true;
  } catch { return false; }
}

const reopenedKey = 'lq:reopened-graphics';

/** 지도를 보여 주기 전에 그래픽 연결이 끊긴 실패 */
export class GraphicsLost extends Error {
  constructor() { super('그래픽 연결이 끊겼습니다.'); }
}

/** 3D 화면을 만드는 도중에 연결이 끊긴 실패인지. 끊긴 연결은 셰이더 정밀도를 빈값으로 답해 three.js 가 형식 오류를 낸다. Safari와 Chrome의 문장이다. */
export const lostAtStart = error => error instanceof TypeError && /getShaderPrecisionFormat|null \(reading 'precision'\)/.test(error.message);

/** 지도를 보여 주기 전에 끊긴 연결은 한 번만 다시 연다. `reopened` 가 불리면 다시 셀 수 있다. */
export function mayReopen(store = () => sessionStorage) {
  try {
    const kept = store();
    if (kept.getItem(reopenedKey)) return false;
    kept.setItem(reopenedKey, '1');
    return true;
  } catch { return false; }
}

const closedKey = 'lq:closed-graphics';

/** 끊긴 지도는 안내를 띄운 뒤에도 메모리를 쥐고 있다. 한 번 더 열어 앞 프로세스를 놓게 하고, 새 화면은 지도 없이 안내만 띄운다.
 * 표시를 남기지 못하면 거짓이고, 그때는 지금 화면에서 안내한다. */
export function leaveClosed(store = () => sessionStorage) {
  try { store().setItem(closedKey, '1'); return true; } catch { return false; }
}

/** 앞 화면이 끊긴 지도를 놓고 온 것인지. 한 번만 참이라 다음에는 지도를 연다. */
export function cameClosed(store = () => sessionStorage) {
  try {
    const kept = store(), closed = kept.getItem(closedKey) === '1';
    kept.removeItem(closedKey);
    return closed;
  } catch { return false; }
}

export function reopened(store = () => sessionStorage) {
  try { store().removeItem(reopenedKey); } catch {}
}

/** 원인에 맞는 제목과 사용자가 할 일. `reload` 가 참이면 단추가 페이지를 새로 불러온다. */
export function openFailure(error) {
  if (error instanceof GraphicsLost) return { ...openingFailures.lost, reload: true };
  if (/WebGL context/i.test(error?.message ?? '')) return { ...openingFailures.graphics, reload: true };
  if (lostFile(error) || lostLine(error)) return { ...openingFailures.files, reload: true };
  return { title: '지도 자료를 열 수 없습니다.' };
}

/** 고른 모드를 이어 여는 통행증을 들고 다시 연다. 주소가 첫 화면이면 첫 화면을 연다. 앞에 나와 있을 때만 다시 연다.앱을 내린 동안 부르면 아이폰은 다시 열지 않고 멈춘 지도를 남긴다. 돌아온 뒤에도 남아 있으면 주소를 새로 연다. */
export function reloadInFront(page = document, place = location, wait = setTimeout) {
  if (page.hidden) {
    page.addEventListener('visibilitychange', function shown() {
      if (page.hidden) return;
      page.removeEventListener('visibilitychange', shown);
      reloadInFront(page, place, wait);
    });
    return;
  }
  allowReopen();
  if (isLocalApp(place)) {
    void openPage(place.href, globalThis, { reload: true });
    return;
  }
  place.reload();
  wait(() => {
    if (page.hidden) reloadInFront(page, place, wait);
    else place.replace(place.href);
  }, 4000);
}

/** 지도가 열리지 않았거나 다시 열린 까닭을 센다. 화면은 탐색과 전투로 가르고, 브라우저 종류와 판만 함께 남는다. */
export function tellFailure(kind, { place = location, send = fetch } = {}) {
  const screen = new URLSearchParams(place.search).has('battle') ? 'game-map/battle' : 'game-map';
  send('/api/failures', { method: 'POST', keepalive: true, body: JSON.stringify({ failures: [kind + ' ' + screen] }) }).catch(() => {});
}

/** 잡지 못한 스크립트 오류를 탐색과 전투에서 한 번씩만 센다. 확장 프로그램의 오류, 취소, 연결이 끊겨 받지 못한 파일은 세지 않는다. */
export function watchScripts(page = window, tell = tellFailure) {
  const told = new Set();
  const count = error => {
    const battle = new URLSearchParams(page.location.search).has('battle');
    if (told.has(battle) || page.navigator.onLine === false || !error?.stack?.includes(page.location.origin + '/') || error.name === 'AbortError' || lostFile(error) || lostLine(error)) return;
    told.add(battle);
    tell('script_failed');
  };
  page.addEventListener('error', event => count(event.error));
  page.addEventListener('unhandledrejection', event => count(event.reason));
}

/** 열지 못한 까닭이 새로 열면 풀리는 것이면 페이지를 다시 연다. `closed` 는 끊겨서 다시 연 페이지다. */
export function reloadsAfter(error, closed) {
  if (shouldReload(error)) console.warn(error);
  else if (!(error instanceof GraphicsLost) || closed || !leaveClosed()) return false;
  reloadInFront();
  return true;
}
