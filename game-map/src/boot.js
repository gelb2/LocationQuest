// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import { expecting, watchQuiet } from '../../game-mode/src/arrivals.js';
import { tellFailure } from './mapped/open-failure.js';
import { openSoundSettings } from './shared/sound-settings.js';
import { turnCity } from './boot-city.js';
import { relabel, say } from './shared/copy/index.js';
import { battleTongue } from './shared/copy/tongue.js';
import { stalledCover } from './shared/opening-words.js';
import { aimedPlace, allowReopen, chooseMode, forgetPlace, leaveMode, openBattle, openCity } from './shared/entry-pass.js';
import { openPage } from './mapped/fresh-page.js';
import { battleToResume } from './battle/on-page/kept.js';
import { cityFor } from './mapped/city.js';

export { firstScreen } from './shared/entry-pass.js';

/** 언어를 바꾸면 다시 적는 글. */
const worded = (element, text) => { element.dataset.say = text; element.textContent = say(text); };

/** 막의 `다시 시도`. 고른 모드를 여는 중이었으면 그 모드를, 아니면 첫 화면을 다시 연다. */
const openAgain = () => { allowReopen(); void openPage(location.href, globalThis, { reload: true }); };

/** 서울이 아닌 도시의 지도는 새 페이지로 연다. */
const cityPages = { gwangju: '/game-map/index.html?city=gwangju&view=3d' };
/** 서울이 아닌 도시의 전투. 작전을 고르는 화면이 없어 그 도시의 출발 자리에서 바로 시작한다. */
const battlePages = { gwangju: cityPages.gwangju + '&battle=1' };
const cityOf = address => cityFor(new URLSearchParams(address.slice(address.indexOf('?')))).id;

const phases = {
  map: '서울 지도를 불러오는 중',
  battle: '전투와 효과음을 준비하는 중',
  page: '3D 지도 여는 중',
  models: '모형과 효과음을 준비하는 중',
  scene: '첫 장면을 그리는 중',
  gpu: '그래픽 준비를 마치는 중',
};

/** 로딩 막을 덮은 동안 받던 파일이 멈추면 안내와 다시 시도 단추를 보인다. 받던 것은 그대로 두고, 다시 오면 거둔다. 첫 화면, 탐색, 전투의 막 모두 고른 언어로 적는다. 돌려준 함수를 부르면 그만 살핀다. */
function watchLine(screen) {
  const word = screen.querySelector('.boot-stalled'), retry = screen.querySelector('.boot-retry');
  function show(on) {
    const tongue = battleTongue();
    const [notice, again] = stalledCover[tongue];
    word.textContent = on ? notice : '';
    word.lang = retry.lang = tongue;
    retry.textContent = again;
    retry.hidden = !on;
  }
  const stop = watchQuiet(show);
  return () => { stop(); show(false); };
}

/** 지도 주소로 연 페이지가 메인화면으로 나갈 때 쓸 메뉴. 배경 그림은 첫 로딩에서 받아 두고(`ready`), 메뉴는 나갈 때 숨긴 채 붙인다(`mount`). */
export function spareBoot() {
  const source = document.getElementById('boot-template')?.content.querySelector('#boot-poster');
  if (!source) return undefined;
  const poster = document.importNode(source, true);
  return { ready: poster.querySelector('img').decode().catch(() => {}), mount: () => mountBoot(poster) };
}

export function mountBoot(poster) {
  const template = document.getElementById('boot-template');
  const screen = document.getElementById('boot') ?? template?.content.firstElementChild.cloneNode(true);
  if (!screen) return;
  if (poster) {
    screen.querySelector('#boot-poster').replaceWith(poster);
    screen.hidden = true;
  }
  // 본뜬 첫 화면은 `relabel` 이 들어가지 않는 template 에서 나오므로 붙일 때 적는다.
  if (!screen.isConnected) { template.after(screen); relabel(screen); }
  const posterOnly = navigator.connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (posterOnly) screen.dataset.still = '';
  const menu = screen.querySelector('nav');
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
  const complete = new Set();
  retry.addEventListener('click', openAgain);
  let unwatch;
  const gate = on => {
    unwatch?.();
    unwatch = on ? watchLine(screen) : undefined;
    screen.toggleAttribute('data-loading', on);
    menu.inert = on;
    if (preferences) preferences.disabled = on;
  };
  gate(true);
  const tally = (key, count) => {
    if (!count || !meters.has(key)) return;
    const { meter, value } = meters.get(key);
    if (Number.isSafeInteger(count.total) && count.total > 0 && count.done === count.total) complete.add(key);
    else complete.delete(key);
    meter.max = count.total;
    meter.value = count.done;
    value.textContent = count.done + ' / ' + count.total + (key === 'tiles' ? 'MB' : '');
    counts.hidden = false;
  };
  performance.mark('첫 화면 준비 시작');
  // `held` 는 누른 단추가 하는 일이다. 끝날 때까지 다른 단추를 듣지 않는다.
  let lent = false, held;
  const home = () => { leaveMode(); forgetPlace(); held = undefined; };
  const boot = {
    looking: true,
    audioReady: undefined,
    events: undefined,
    get loading() { return screen.hasAttribute('data-loading'); },
    get onScreen() { return !screen.hidden; },
    /** 움직이는 지도 대신 그림만 보인다. 데이터 절약이나 움직임 줄이기를 켰다. */
    get still() { return Boolean(posterOnly); },
    /** 탐색 지도 위에 로딩 막으로 덮여 있다. 이때 열지 못한 지도는 첫 화면이 아니라 탐색의 실패 화면으로 알린다. */
    get lent() { return lent; },
    phase(key, count) {
      if (boot.error || !boot.loading) return;
      if (phases[key] && label.textContent !== say(phases[key])) worded(label, phases[key]);
      tally(key, count);
    },
    /** 터치 기기가 첫 화면과 같은 페이지에서 전투를 만드는 동안 로딩 막을 다시 덮는다. 문구는 하나만 두고 모형과 효과음의 수를 올린다. */
    cover() {
      const hidden = screen.hidden, before = lent;
      let open = true;
      lent ||= hidden;
      screen.hidden = false;
      gate(true);
      worded(label, phases.battle);
      return {
        count: tally,
        close() {
          if (!open) return;
          open = false;
          gate(false);
          counts.hidden = true;
          screen.hidden = hidden;
          lent = before;
        },
      };
    },
    async ready(scene) {
      const image = screen.querySelector('img');
      // 그림이나 음악 하나를 받지 못해도 지도와 전투는 연다.
      await expecting(Promise.all([image.decode().catch(() => {}), Promise.resolve(boot.audioReady).catch(console.error), boot.events?.settle(), document.fonts?.ready]));
      if (screen.hidden || !boot.looking || boot.error) return;
      if (!scene.flyingOver || !scene.mode?.battleReady) throw new Error('첫 화면의 지도와 전투 장면이 준비되지 않았습니다.');
      if (!complete.has('models') || !complete.has('effects')) throw new Error('모형과 효과음 준비가 끝나지 않았습니다.');
      performance.mark('서울 비행 첫 장면');
      if (!posterOnly) {
        screen.dataset.live = '';
        scene.startFlight();
      }
      gate(false);
      performance.mark('첫 화면 준비 완료');
    },
    /** 메뉴 뒤에 세워 둔 지도가 다시 움직인다. 배경 그림을 걷는다. */
    live() { if ('rest' in screen.dataset) screen.dataset.live = ''; },
    /** 서 있는 지도 위에 메뉴만 띄운다. 로딩 막을 덮지 않고, 지도가 다시 움직일 때까지 배경은 첫 로딩에서 받은 그림이다. */
    rest() {
      home();
      // 숨긴 동안 브라우저가 풀어 둔 그림을 버렸으면 메뉴와 같은 장에 다시 푼다.
      screen.querySelector('img').decoding = 'sync';
      delete screen.dataset.live;
      screen.dataset.rest = '';
      screen.hidden = false;
      document.body.dataset.boot = '';
      boot.looking = true;
      counts.hidden = true;
      gate(false);
      performance.mark('첫 화면 메뉴');
    },
    returning() {
      home();
      screen.hidden = false;
      delete screen.dataset.live;
      document.body.dataset.boot = '';
      boot.looking = true;
      counts.hidden = true;
      gate(true);
      boot.phase('map');
    },
    failed({ title, action, reload } = {}) {
      if (boot.error) return;
      gate(true);
      unwatch();
      boot.looking = false;
      boot.error = true;
      screen.dataset.error = '';
      worded(screen.querySelector('.boot-loading strong'), reload ? title : '준비를 마치지 못했습니다');
      counts.hidden = true;
      worded(label, reload && action ? action : '다시 시도하면 첫 화면을 새로 불러옵니다.');
      retry.hidden = false;
      tellFailure('map_failed');
    },
    descending(on) { screen.toggleAttribute('data-descending', on); },
    leave() {
      boot.descending(false);
      boot.looking = false;
      boot.choice = undefined;
      screen.hidden = true;
      delete screen.dataset.rest;
      delete document.body.dataset.boot;
    },
  };
  /** 새 페이지로 떠나는 동안 덮는다. */
  const depart = key => { gate(true); counts.hidden = true; worded(label, phases[key]); };
  const start = mode => { chooseMode(mode); return boot.choose?.(mode); };
  const starts = {
    /** 고른 도시로 간다. 서울은 이 페이지에서, 다른 도시와 받은 링크의 장소는 새 페이지로 연다. */
    explore() {
      const city = turn?.dataset.city ?? 'seoul', place = aimedPlace(), address = place && cityOf(place) === city ? place : cityPages[city];
      if (address && openCity(address)) return depart('page');
      // 저장을 거부하는 브라우저는 새 페이지로 가지 못한다. 고른 도시가 서울일 때만 이 페이지에서 연다.
      return city === 'seoul' ? start('explore') : undefined;
    },
    /** 고른 도시의 전투로 간다. 이 탭에서 갑자기 닫힌 그 도시의 전투가 있으면 잇는다. 없으면 서울은 작전을 고르고, 다른 도시는 새 전투를 연다. */
    battle() {
      const city = turn?.dataset.city ?? 'seoul', address = battleToResume(globalThis, city) ?? battlePages[city];
      if (address && openBattle(address)) return depart('battle');
      // 저장을 거부하는 브라우저에서 다른 도시를 골랐을 때 서울의 작전을 대신 열지 않는다.
      return city === 'seoul' ? start('battle') : undefined;
    },
  };
  for (const button of screen.querySelectorAll('[data-entry]')) button.addEventListener('click', async () => {
    if (boot.loading || held) return;
    const mine = held = {};
    try { await starts[button.dataset.entry](); }
    catch (error) { console.error(error); }
    finally { if (held === mine) held = undefined; }
  });
  if (poster) boot.looking = false;
  else {
    document.body.dataset.boot = '';
    document.title = say('LocationQuest · 서울 탐색과 ARGOS');
  }
  return boot;
}

/** 첫 화면을 띄우지 않는 페이지는 그 화면을 로딩 막의 원본으로 남긴다. 닫힌 홈 화면 앱은 첫 주소로 다시 열려 전투를 잇는데, 첫 화면 페이지에는 원본이 따로 없다. */
export function keepLoadingScreen() {
  const screen = document.getElementById('boot');
  if (!screen) return;
  if (document.getElementById('boot-template')) return screen.remove();
  const source = document.createElement('template');
  source.id = 'boot-template';
  source.content.append(screen);
  document.body.append(source);
}

/** 지도나 전투를 만드는 동안 첫 화면과 같은 로딩 막으로 덮는다. 터치 기기가 쓴다.
 * `over` 는 열린 지도 위에 덮는 경우다. 화면 배치를 바꾸지 않아 지도의 크기가 그대로다. */
export function coverLoading(battle, over) {
  const source = document.getElementById('boot-template')?.content.firstElementChild;
  if (!source) return;
  const screen = source.cloneNode(true);
  screen.querySelector('#boot-poster').remove();
  worded(screen.querySelector('.boot-phase'), phases[battle ? 'battle' : 'map']);
  relabel(screen);
  screen.setAttribute('data-loading', '');
  screen.querySelector('.boot-retry').addEventListener('click', openAgain);
  const unwatch = watchLine(screen);
  let open = true;
  if (!over) document.body.dataset.boot = '';
  document.body.append(screen);
  return { close() {
    if (!open) return;
    open = false;
    unwatch();
    screen.remove();
    if (!over) delete document.body.dataset.boot;
  } };
}
