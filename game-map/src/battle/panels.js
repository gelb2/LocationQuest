// 정본: [음악 플레이어](../../../design/BATTLE-CANON.md#음악-플레이어)
/** 휴대전화 전투에서는 음악 플레이어와 시계 가운데 하나만 편다. 휴대전화와 태블릿에서 멈추거나 명령을 열면 판을 접는다. */
export function keepOnePanel(player, body = document.body, signal) {
  // 편 판을 body 에 적는다. 화면은 이 표지만 보고 자리를 비켜, 말풍선과 무전이 바뀔 때 다시 찾지 않는다.
  const list = player.dock.querySelector('.music-list');
  const mark = () => {
    const { dock } = player, on = !dock.hidden, video = on && dock.hasAttribute('data-video');
    const open = [on && 'music', on && !list.hidden && 'list', video && 'video', video && !dock.hasAttribute('data-covered') && 'film'].filter(Boolean).join(' ');
    if ((body.getAttribute('data-panels') ?? '') === open) return;
    if (open) body.setAttribute('data-panels', open); else body.removeAttribute('data-panels');
  };
  const seen = new MutationObserver(mark);
  const observe = (callback, options) => {
    const observer = new MutationObserver(callback);
    observer.observe(body, options);
    signal?.addEventListener('abort', () => observer.disconnect(), { once: true });
  };
  seen.observe(player.dock, { attributes: true, attributeFilter: ['hidden', 'data-video', 'data-covered'] });
  seen.observe(list, { attributes: true, attributeFilter: ['hidden'] });
  signal?.addEventListener('abort', () => seen.disconnect(), { once: true });
  mark();
  const phoneBattle = () => body.hasAttribute('data-battle') && body.dataset.device === 'phone';
  const foldTime = () => {
    const watch = document.querySelector('#timeline[data-open]');
    watch?.removeAttribute('data-open');
    body.removeAttribute('data-clock-open');
    watch?.querySelector('.time-key').setAttribute('aria-expanded', 'false');
  };
  // 누른 단추가 제 일을 마친 뒤에 읽는다. 전투의 판 안에서 난 누름은 밖으로 나오지 않는 것이 있어 내려가는 길에 듣는다.
  addEventListener('click', event => {
    const key = event.target.closest?.('.music-key, #timeline .time-key');
    if (!key) return;
    setTimeout(() => {
      if (signal?.aborted || !phoneBattle()) return;
      if (key !== player.key) { if (key.getAttribute('aria-expanded') === 'true') player.fold(); }
      else if (!player.dock.hidden) foldTime();
    });
  }, { capture: true, signal });
  // 화면을 덮는 판이 새로 열리면 영상 칸을 접는다. 영상은 가려진 채로 틀지 않는다.
  let covered = false;
  observe(() => {
    const now = Boolean(document.querySelector('#battle-hud[data-command], #argos-archive:not([hidden]), #battle-navigation[open], #map-sound[open], #battle-debrief[open]'))
      || body.hasAttribute('data-armory');
    if (now && !covered && player.video?.()) player.fold();
    covered = now;
  }, { subtree: true, attributes: true, attributeFilter: ['data-command', 'data-armory', 'open', 'hidden'] });
  // 전투에 들어오거나 명령·멈춤 화면이 열릴 때.
  let commanding = false;
  observe(() => {
    const open = Boolean(document.querySelector('#battle-hud[data-command]'));
    if (open && !commanding && body.hasAttribute('data-battle') && body.dataset.device !== 'desktop') { player.fold(); foldTime(); }
    commanding = open;
  }, { subtree: true, attributes: true, attributeFilter: ['data-command'] });
  observe(() => {
    if (phoneBattle() && !player.dock.hidden) foldTime();
  }, { attributes: true, attributeFilter: ['data-battle'] });
}
