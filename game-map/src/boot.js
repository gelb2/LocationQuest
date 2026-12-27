// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import { expecting, watchQuiet } from '../../game-mode/src/arrivals.js';
import { tellFailure } from './mapped/open-failure.js';
import { turnCity } from './boot-city.js';
import { relabel, say } from './shared/copy/index.js';
import { battleTongue } from './shared/copy/tongue.js';
import { hasMapEntry } from '../../src/shared/server/map-entry.mjs';

/** 언어를 바꾸면 다시 적는 글. */
const worded = (element, text) => { element.dataset.say = text; element.textContent = say(text); };

/** 첫 화면을 띄우는 주소인지. */
export const firstScreen = (path, query) => !hasMapEntry(query) && (path === '/' || path === '/game-map/home.html');

const phases = {
  map: '서울 지도를 불러오는 중',
  battle: '전투와 효과음을 준비하는 중',
  models: '모형과 효과음을 준비하는 중',
  scene: '첫 장면을 그리는 중',
  gpu: '그래픽 준비를 마치는 중',
};

/** 통신이 멈추면 번역 파일도 받지 못하므로 로딩 막이 네 언어를 들고 있는다. */
const stalled = {
  ko: ['통신이 멈췄습니다. 인터넷 연결을 확인하고 다시 시도하세요.', '다시 시도'],
  en: ['The connection has stalled. Check your internet connection and try again.', 'Try again'],
  ja: ['通信が止まりました。インターネット接続を確認して、もう一度お試しください。', '再試行'],
  de: ['Die Verbindung steht still. Prüfe deine Internetverbindung und versuche es erneut.', 'Erneut versuchen'],
};

/** 로딩 막을 덮은 동안 통신이 멈추면 안내와 다시 시도 단추를 보인다. 받던 것은 그대로 두고, 다시 오면 거둔다. 첫 화면, 탐색, 전투의 막 모두 고른 언어로 적는다. 돌려준 함수를 부르면 그만 살핀다. */
function watchLine(screen) {
  const word = screen.querySelector('.boot-stalled'), retry = screen.querySelector('.boot-retry');
  function show(on) {
    const tongue = battleTongue();
    const [notice, again] = stalled[tongue];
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
  turnCity(menu, matchMedia('(prefers-reduced-motion: reduce)').matches);
  const label = screen.querySelector('.boot-phase');
  const retry = screen.querySelector('.boot-retry');
  const counts = screen.querySelector('.boot-counts');
  const meters = new Map([...counts.querySelectorAll('label')].map(row => [
    row.dataset.work, { meter: row.querySelector('progress'), value: row.querySelector('span') },
  ]));
  const complete = new Set();
  retry.addEventListener('click', () => location.reload());
  let unwatch;
  const gate = on => {
    unwatch?.();
    unwatch = on ? watchLine(screen) : undefined;
    screen.toggleAttribute('data-loading', on);
    menu.inert = on;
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
  let lent = false;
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
      worded(label, reload ? action : '다시 시도하면 첫 화면을 새로 불러옵니다.');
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
  for (const link of screen.querySelectorAll('[data-entry]')) link.addEventListener('click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (boot.loading) return;
    boot.choice = link.dataset.entry;
    boot.choose?.(boot.choice);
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
  screen.querySelector('.boot-retry').addEventListener('click', () => location.reload());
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
