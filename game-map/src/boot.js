// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
export function mountBoot() {
  const screen = document.getElementById('boot');
  if (!screen) return;
  const posterOnly = navigator.connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (posterOnly) screen.dataset.still = '';
  const boot = {
    looking: !posterOnly,
    get onScreen() { return !screen.hidden; },
    async ready(scene) {
      await screen.querySelector('img').decode().catch(() => {});
      if (screen.hidden || boot.choice === 'explore' || !boot.looking) return;
      performance.mark('서울 비행 첫 장면');
      screen.dataset.live = '';
      scene.startFlight();
    },
    returning(scene) {
      screen.hidden = false;
      delete screen.dataset.live;
      document.body.dataset.boot = '';
      boot.looking = Boolean(!posterOnly && scene);
    },
    failed() { boot.looking = false; boot.failedWebgl = true; },
    leave() {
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
  return boot;
}
