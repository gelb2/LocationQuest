// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import { expecting } from '../../game-mode/src/arrivals.js';
import { tellFailure } from './mapped/open-failure.js';
import { openSoundSettings } from './shared/sound-settings.js';
import { turnCity } from './boot-city.js';
import { relabel, say } from './shared/copy/index.js';
import { aimedPlace, forgetPlace, openBattle, openCity, standaloneMode, webStandaloneMode, webStandaloneTitle } from './shared/entry-pass.js';
import { openAgain, phases, watchLine, worded } from './shared/loading-cover.js';
import { cityFor } from './mapped/city.js';

export { firstScreen } from './shared/entry-pass.js';

const cityOf = address => cityFor(new URLSearchParams(address.slice(address.indexOf('?')))).id;

export function mountBoot() {
  const template = document.getElementById('boot-template');
  const screen = document.getElementById('boot') ?? template?.content.firstElementChild.cloneNode(true);
  if (!screen) return;
  // 본뜬 첫 화면은 `relabel` 이 들어가지 않는 template 에서 나오므로 붙일 때 적는다.
  if (!screen.isConnected) { template.after(screen); relabel(screen); }
  const posterOnly = navigator.connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (posterOnly) screen.dataset.still = '';
  const menu = screen.querySelector('nav');
  const standalone = standaloneMode(window) ?? webStandaloneMode(window.location?.hostname);
  if (standalone) {
    screen.dataset.standalone = standalone;
    menu.querySelector(`[data-entry]:not([data-entry="${standalone}"])`)?.remove();
    worded(screen.querySelector('.boot-description'), standalone === 'explore'
      ? '서울과 경기도 광주시를 둘러봅니다.'
      : '서울과 경기도 광주시에서 아르고스 전투를 시작합니다.');
    const branded = webStandaloneTitle(standalone);
    if (branded && typeof document !== 'undefined') document.title = branded;
  }
  const preferences = screen.querySelector('.boot-settings');
  preferences?.addEventListener('click', openSoundSettings);
  const aimed = aimedPlace();
  turnCity(menu, matchMedia('(prefers-reduced-motion: reduce)').matches, aimed && cityOf(aimed));
  // 도시를 직접 고르면 받은 링크의 장소로 가지 않는다.
  const turn = menu.querySelector('.boot-turn');
  turn?.addEventListener('click', () => forgetPlace());
  const label = screen.querySelector('.boot-phase');
  const retry = screen.querySelector('.boot-retry');
  const counts = screen.querySelector('.boot-counts');
  const meters = new Map([...counts.querySelectorAll('label')].map(row => [
    row.dataset.work, { meter: row.querySelector('progress'), value: row.querySelector('span') },
  ]));
  retry.addEventListener('click', openAgain);
  let unwatch, closed = false;
  const gate = on => {
    unwatch?.();
    unwatch = on && !closed ? watchLine(screen) : undefined;
    screen.toggleAttribute('data-loading', on);
    menu.inert = on;
    if (preferences) preferences.disabled = on;
  };
  gate(true);
  const tally = (key, count) => {
    if (!count || !meters.has(key)) return;
    const { meter, value } = meters.get(key);
    meter.max = count.total;
    meter.value = count.done;
    value.textContent = count.done + ' / ' + count.total + (key === 'tiles' ? 'MB' : '');
    counts.hidden = false;
  };
  performance.mark('첫 화면 준비 시작');
  // `held` 는 누른 단추가 하는 일이다. 끝날 때까지 다른 단추를 듣지 않는다.
  let held;
  const boot = {
    get loading() { return screen.hasAttribute('data-loading'); },
    still: Boolean(posterOnly),
    close() { closed = true; unwatch?.(); unwatch = undefined; },
    phase(key, count) {
      if (boot.error || !boot.loading) return;
      if (phases[key] && label.textContent !== say(phases[key])) worded(label, phases[key]);
      tally(key, count);
    },
    async ready(scene) {
      const image = screen.querySelector('img');
      await expecting(Promise.all([image.decode().catch(() => {}), document.fonts?.ready]));
      if (boot.error || closed) return;
      if (scene) {
        if (!scene.flyingOver) throw new Error('서울 비행의 첫 장면을 준비하지 못했습니다.');
        performance.mark('서울 비행 첫 장면');
        screen.dataset.live = '';
        scene.startFlight();
      }
      gate(false);
      performance.mark('첫 화면 준비 완료');
    },
    failed({ title, action, reload } = {}) {
      if (boot.error) return;
      gate(true);
      unwatch?.();
      boot.error = true;
      screen.dataset.error = '';
      worded(screen.querySelector('.boot-loading strong'), reload ? title : '준비를 마치지 못했습니다');
      counts.hidden = true;
      worded(label, reload && action ? action : '다시 시도하면 첫 화면을 새로 불러옵니다.');
      retry.hidden = false;
      tellFailure('map_failed');
    },
  };
  function start(mode) {
    const city = turn?.dataset.city ?? 'seoul';
    const place = aimedPlace(), query = new URLSearchParams(location.search);
    query.set('city', city);
    query.set('view', '3d');
    if (mode === 'battle') query.set('battle', '1');
    const address = mode === 'explore' && place && cityOf(place) === city ? place : '/game-map/index.html?' + query;
    if ((mode === 'battle' ? openBattle : openCity)(address, window)) {
      gate(true);
      counts.hidden = true;
      worded(label, phases[mode === 'battle' ? 'battle' : 'page']);
    } else {
      worded(label, '탭 저장소를 사용할 수 없습니다. 브라우저 설정에서 저장을 허용한 뒤 다시 시도하세요.');
      const notice = screen.querySelector('.boot-stalled');
      worded(notice, label.dataset.say);
      notice.classList.add('boot-entry-error');
    }
  }
  for (const button of screen.querySelectorAll('[data-entry]')) button.addEventListener('click', () => {
    if (boot.loading || held) return;
    held = true;
    try { start(button.dataset.entry); }
    finally { held = false; }
  });
  document.body.dataset.boot = '';
  document.title = say('LocationQuest · 서울 탐색과 ARGOS');
  return boot;
}
