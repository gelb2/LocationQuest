// 정본: [음악 플레이어](../../../game-mode/README.md#음악-플레이어)
/** 휴대전화 전투에서는 음악 플레이어와 시계 가운데 하나만 편다. 휴대전화와 태블릿에서 멈추거나 명령을 열면 판을 접는다. */
export function keepOnePanel(player, body = document.body) {
  const phoneBattle = () => body.hasAttribute('data-battle') && body.dataset.device === 'phone';
  const foldTime = () => {
    const watch = document.querySelector('#timeline[data-open]');
    watch?.removeAttribute('data-open');
    watch?.querySelector('.time-key').setAttribute('aria-expanded', 'false');
  };
  // 누른 단추가 제 일을 마친 뒤에 읽는다. 전투의 판 안에서 난 누름은 밖으로 나오지 않는 것이 있어 내려가는 길에 듣는다.
  addEventListener('click', event => {
    const key = event.target.closest?.('.music-key, #timeline .time-key');
    if (!key) return;
    setTimeout(() => {
      if (!phoneBattle()) return;
      if (key !== player.key) { if (key.getAttribute('aria-expanded') === 'true') player.fold(); }
      else if (!player.dock.hidden) foldTime();
    });
  }, { capture: true });
  // 전투에 들어오거나 명령·멈춤 화면이 열릴 때.
  let commanding = false;
  new MutationObserver(() => {
    const open = Boolean(document.querySelector('#battle-hud[data-command]'));
    if (open && !commanding && body.hasAttribute('data-battle') && body.dataset.device !== 'desktop') { player.fold(); foldTime(); }
    commanding = open;
  }).observe(body, { subtree: true, attributes: true, attributeFilter: ['data-command'] });
  new MutationObserver(() => {
    if (phoneBattle() && !player.dock.hidden) foldTime();
  }).observe(body, { attributes: true, attributeFilter: ['data-battle'] });
}
