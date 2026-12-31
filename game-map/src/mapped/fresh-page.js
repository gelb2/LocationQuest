// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 지도 화면은 열 때마다 새 프로세스에서 시작한다(cloudflare/fresh-page.mjs). Safari는 그때 `history.state` 를 버리므로 탭 저장소로 옮긴다.
import { isLocalApp, onBeforeOpenPage, openPage } from '../shared/entry-pass.js';

export { isLocalApp, openPage };

const kept = 'lq:left-state', cookie = /(?:^|;\s*)lq_page=([01])/;
/** 떠난 뒤 이 시간(ms) 안에 같은 주소로 열린 화면만 앞 화면의 이어 열기로 본다. */
const reopening = 15000;

/** 떠나는 화면의 `history.state` 를 남긴다. 다른 pagehide 처리가 상태를 다 적은 뒤에 부른다. */
export function leaveState(page = window, now = Date.now()) {
  try {
    const { state } = page.history;
    if (state) page.sessionStorage.setItem(kept, JSON.stringify({ href: page.location.href, at: now, state }));
    else page.sessionStorage.removeItem(kept);
  } catch { /* 저장을 거부하면 복구 자리 없이 연다. */ }
}

onBeforeOpenPage(page => leaveState(page));

/** 방금 떠난 같은 주소를 다시 열었고 브라우저가 상태를 잃었으면 되살린다. 한 번만 쓴다. */
export function returnState(page = window, now = Date.now()) {
  try {
    const left = JSON.parse(page.sessionStorage.getItem(kept));
    page.sessionStorage.removeItem(kept);
    if (!left || page.history.state || left.href !== page.location.href || now - left.at > reopening) return;
    page.history.replaceState(left.state, '');
  } catch { /* 저장을 거부하면 복구 자리 없이 연다. */ }
}

/** 새로고침은 앞에 있는 탭이 한다. 앞에 나올 때마다 이 화면의 값을 쿠키에 적어, 다른 탭이 바꾼 값과 섞이지 않게 한다. */
export function claimPage(document) {
  const mine = cookie.exec(document.cookie)?.[1];
  if (!mine) return;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) document.cookie = `lq_page=${mine}; Path=/; Secure; SameSite=Lax`;
  });
}
