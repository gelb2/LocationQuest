// 아이콘으로 연 SB 치트의 첫 문서. 단계가 바뀔 때만 기록하고 메뉴가 열리면 관찰을 끝낸다.
(() => {
  const home = location.pathname === '/game-map/home.html';
  if ((!home && location.pathname !== '/game-map/battle.html') || window.top !== window) return;
  const send = window.fetch.bind(window);
  const note = text => send('/__app/tell', { method: 'POST', body: JSON.stringify(['시작', text]) }).catch(() => {});
  const viewport = () => [document.visibilityState, innerWidth, innerHeight].join(' ');
  note('스크립트 ' + viewport());
  // 모듈을 기다리는 동안에도 HTML의 로딩 화면은 먼저 그릴 수 있다.
  let drawn = false, menu = false;
  function firstFrame() {
    const boot = document.getElementById('boot');
    const target = boot?.querySelector(boot.hasAttribute('data-loading') ? '.boot-loading strong' : '[data-entry]');
    const box = target?.getBoundingClientRect();
    if (document.visibilityState === 'visible' && box?.width > 0 && box.height > 0 &&
        box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight &&
        getComputedStyle(target).visibility === 'visible' && target.checkVisibility?.({ checkOpacity: true }) !== false) {
      drawn = true;
      note('그리기 요청 ' + viewport());
      if (menu) note(home ? '첫 메뉴' : '전투 로딩 완료');
    } else if (document.readyState !== 'complete' || boot) {
      requestAnimationFrame(firstFrame);
    }
  }
  requestAnimationFrame(firstFrame);
  // 정적 시작 문서를 모두 받은 뒤에만 판단한다. 스크립트가 그릴 페이지는 기다린다.
  addEventListener('load', () => {
    const body = document.body;
    if (body && !body.childElementCount && !body.textContent.trim() && !document.scripts.length) note('빈 문서');
  }, { once: true });
  addEventListener('DOMContentLoaded', () => {
    const boot = document.getElementById('boot'), phase = boot?.querySelector('.boot-phase');
    if (!phase) return note('로딩 화면 없음');
    let last;
    const changed = () => {
      if (boot.hasAttribute('data-error')) {
        note('준비 실패');
        observer.disconnect();
      } else if ((home && !boot.hasAttribute('data-loading') && !boot.hidden) || (!home && !boot.isConnected)) {
        menu = true;
        if (drawn) note(home ? '첫 메뉴' : '전투 로딩 완료');
        observer.disconnect();
      } else if (last !== phase.textContent) {
        last = phase.textContent;
        note('준비 ' + last.slice(0, 80));
      }
    };
    const observer = new MutationObserver(changed);
    observer.observe(boot, { attributeFilter: ['data-loading', 'data-error'] });
    if (!home) observer.observe(document.body, { childList: true });
    observer.observe(phase, { childList: true, characterData: true, subtree: true });
    changed();
  }, { once: true });
})();
