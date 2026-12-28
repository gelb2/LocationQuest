// 아이콘으로 연 SB 치트의 첫 문서. 단계가 바뀔 때만 기록하고 메뉴가 열리면 관찰을 끝낸다.
(() => {
  if (location.pathname !== '/game-map/home.html' || window.top !== window) return;
  const send = window.fetch.bind(window);
  const note = text => send('/__app/tell', { method: 'POST', body: JSON.stringify(['시작', text]) }).catch(() => {});
  const viewport = () => [document.visibilityState, innerWidth, innerHeight].join(' ');
  note('스크립트 ' + viewport());
  addEventListener('DOMContentLoaded', () => {
    const boot = document.getElementById('boot'), phase = boot?.querySelector('.boot-phase');
    if (!phase) return note('로딩 화면 없음');
    let last;
    const changed = () => {
      if (boot.hasAttribute('data-error')) {
        note('준비 실패');
        observer.disconnect();
      } else if (!boot.hasAttribute('data-loading') && !boot.hidden) {
        note('첫 메뉴');
        observer.disconnect();
      } else if (last !== phase.textContent) {
        last = phase.textContent;
        note('준비 ' + last.slice(0, 80));
      }
    };
    const observer = new MutationObserver(changed);
    observer.observe(boot, { attributeFilter: ['data-loading', 'data-error'] });
    observer.observe(phase, { childList: true, characterData: true, subtree: true });
    changed();
    requestAnimationFrame(() => requestAnimationFrame(() => note('그리기 요청 ' + viewport())));
  }, { once: true });
})();
