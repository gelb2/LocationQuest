// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 작전 화면의 뼈대.
export function operationPage() {
  const dialog = document.createElement('dialog');
  dialog.className = 'argos-operation'; dialog.dataset.tongue = ''; dialog.setAttribute('aria-labelledby', 'argos-operation-title');
  dialog.innerHTML = `
    <header><h2 id="argos-operation-title" data-say="ARGOS 투입"></h2><div class="operation-tabs" hidden>
      <button type="button" aria-pressed="true" data-say="작전 경로"></button><button type="button" data-armory-tab aria-pressed="false" data-say="무장고"></button>
    </div><div class="operation-session" hidden>
      <button type="button" data-resume data-say="이어서"></button><button type="button" data-fresh data-say="처음부터"></button>
    </div><button type="button" data-close data-say-label="닫기">×</button></header>
    <div class="operation-layout">
      <div class="operation-map"><canvas data-say-label="서울 작전 지도"></canvas><div class="operation-pins"></div>
        <span class="operation-origin" aria-hidden="true"></span><div class="operation-log" role="status"></div>
        <div class="operation-zoom"><button type="button" data-say-label="지도 확대">+</button><button type="button" data-say-label="지도 축소">−</button></div>
      </div>
      <section class="operation-controls" data-say-label="작전 경로">
        <div class="operation-edit"><button type="button" data-origin data-say="출발점"></button><strong></strong><button type="button" data-clear data-say="경유지 지우기" hidden></button></div>
        <div class="operation-plans" role="group" data-say-label="경로"></div>
        <footer><button type="button" data-go data-say="출발" disabled></button></footer>
      </section>
    </div>`;
  return dialog;
}
