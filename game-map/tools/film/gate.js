// 페이지가 열리기 전에 넣는다. 촬영을 시작하면 화면 고리를 붙잡아, 그때부터 시간은 rig.js 가 한 순간씩 넘긴다.
(() => {
  const native = window.requestAnimationFrame.bind(window);
  const gate = window.__filmGate = { held: false };
  window.requestAnimationFrame = callback => native(stamp => { if (!gate.held) callback(stamp); });
})();
