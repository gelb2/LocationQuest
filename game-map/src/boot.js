// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
export function mountBoot() {
  const template = document.getElementById('boot-template');
  if (!template) return;
  const screen = template.content.firstElementChild.cloneNode(true);
  let start;
  const posterOnly = navigator.connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const boot = {
    looking: !posterOnly,
    get onScreen() { return !screen.hidden; },
    async ready(scene) {
      await screen.querySelector('img').decode().catch(() => {});
      if (screen.hidden || !boot.looking) return;
      performance.mark('서울 비행 첫 장면');
      screen.dataset.live = '';
      start = setTimeout(() => {
        performance.mark('서울 비행 시작');
        scene.startFlight();
      }, 600);
    },
    returning(scene) {
      screen.hidden = false;
      delete screen.dataset.live;
      document.body.dataset.boot = '';
      boot.looking = Boolean(!posterOnly && scene);
    },
    failed() { boot.looking = false; boot.failedWebgl = true; },
    descending(on) { screen.toggleAttribute('data-descending', on); },
    leave() {
      boot.descending(false);
      clearTimeout(start);
      boot.looking = false;
      boot.choice = undefined;
      screen.hidden = true;
      delete document.body.dataset.boot;
    },
  };
  for (const link of screen.querySelectorAll('[data-entry]')) link.addEventListener('click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    boot.choice = link.dataset.entry;
    boot.choose?.(boot.choice);
  });
  document.body.dataset.boot = '';
  document.title = 'LocationQuest · 서울 탐색과 ARGOS';
  template.after(screen);
  return boot;
}
