// 정본: 설계서 6.4 (편집기와 지도 사이). 주소에 editor=1이 있고 보낸 쪽이 같은 출처일 때만 받는다.
export function startEditorBridge({ enabled, origin = location.origin, target = window.parent, listen = window, handlers }) {
  if (!enabled) return () => {};
  const send = message => target.postMessage(message, origin);
  const receive = ({ origin: from, data }) => {
    if (from !== origin || !data || typeof data.type !== 'string') return;
    switch (data.type) {
      case 'lq-buildings/pick': handlers.pick?.(Boolean(data.on)); break;
      case 'lq-buildings/draft': handlers.draft?.(data.key, data.settings ?? null, data.seq); break;
      case 'lq-buildings/look': handlers.look?.(data.key, data.camera); break;
      default: break;
    }
  };
  listen.addEventListener('message', receive);
  send({ type: 'lq-buildings/ready' });
  return {
    picked: (key, point, tile) => send({ type: 'lq-buildings/picked', key, point, tile }),
    drawn: (key, seq, use) => send({ type: 'lq-buildings/drawn', key, seq, use }),
    close: () => listen.removeEventListener('message', receive),
  };
}
