// 윈도와 맥에서 웹뷰가 키를 받으면 창 전체를 바꾼다. 맥의 창 단추와 기존 단축키도 그대로 쓸 수 있다.
(() => {
  let pending = false;
  addEventListener('keydown', async event => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.shiftKey ||
      !(event.key === 'F11' && !event.altKey || event.key === 'Enter' && event.altKey)) return;
    event.preventDefault();
    event.stopPropagation();
    if (pending || event.repeat) return;
    pending = true;
    try {
      const reply = await fetch('/__desktop/fullscreen', { method: 'POST' });
      if (!reply.ok) throw new Error('전체 화면 전환 실패 ' + reply.status);
    } finally { pending = false; }
  }, true);
})();
