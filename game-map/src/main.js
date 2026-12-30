// 정본: [그래픽 렌더링](../../design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](../../design/RENDERING-STRATEGY-CANON.md)
import { arrived, expecting, watchQuiet } from '../../game-mode/src/arrivals.js';
import { coverLoading, firstScreen, keepLoadingScreen, mountBoot } from './boot.js';
import { openLanguage, say } from './shared/copy/index.js';
import { admitEntry, allowReopen, pictureOnly, watchReturn } from './shared/entry-pass.js';
import { stalledMap } from './shared/opening-words.js';
import { openEvents } from './shared/seoul-events.js';
import { claimPage, leaveState, openPage, returnState } from './mapped/fresh-page.js';
import { returnBattle } from './battle/on-page/kept.js';
import { oneMode } from './mapped/one-mode.js';
import { openFailure, reloadInFront, shouldReload, tellFailure, watchScripts } from './mapped/open-failure.js';
import { saveMapMusic, takeMapMusic } from '../../game-mode/src/ui/music-recovery.mjs';
import { openLandscape } from '../../game-mode/src/landscape.js';
import { keepOnePanel } from './battle/panels.js';

if (window.top === window) {
  watchScripts();
  returnState();
}
// 주소를 읽기 전에 정한다. 첫 화면의 단추로 고르지 않은 지도 주소는 여기서 첫 화면의 주소로 바뀐다.
const entered = admitEntry(window);
if (window.top === window) {
  // 남긴 전투는 단추로 고른 전투의 페이지에만 채운다.
  if (entered === 'battle' && returnBattle(window)) tellFailure('page_closed');
  claimPage(document);
  if (entered) watchReturn(window);
}
const configuration = new URLSearchParams(location.search);
const boot = firstScreen(location.pathname, configuration) ? mountBoot() : undefined;
// 다른 페이지 안에 끼운 지도와 촬영용 지도는 돌리지 않는다.
const whole = window.top === window && !pictureOnly(configuration);
if (whole || configuration.has('battle')) openLandscape(whole);
else delete document.documentElement.dataset.landscape;
document.body.dataset.entryReady = '';
// 게시용 그림과 제작 화면은 둘러보기가 아니다. 도시, 구역, 장소와 2D·3D를 고르는 자리를 잠근다. 찍는 도구가 쓰는 시점 단추는 둔다.
if (window.top === window && pictureOnly(configuration)) for (const part of document.querySelectorAll('.bar, .stage-title, #place-panel, .modes button')) part.inert = true;
// 첫 화면과 탐색의 글은 고른 언어로 적는다. 네 언어는 여기서 함께 받는다.
if (configuration.get('scene') !== 'illustration') openLanguage();
if (boot) {
  configuration.set('city', 'seoul');
  configuration.set('region', 'yongsan');
  configuration.set('view', '3d');
  // 행사 파일은 지도와 나란히 받는다. 막이 걷힌 뒤에는 받지 않는다.
  boot.events = openEvents(true);
} else if (document.body.hasAttribute('data-boot')) {
  keepLoadingScreen();
  delete document.body.dataset.boot;
}
// 전투와 터치 기기의 3D 지도는 모듈을 받기 전부터 로딩 막으로 덮는다. 덮지 않으면 빈 지도와 아직 눌리지 않는 단추가 먼저 보인다.
const fighting = configuration.has('battle');
const cover = !boot && whole && (fighting || oneMode() && configuration.get('view') === '3d') ? coverLoading(fighting) : undefined;

/** 단추를 맡은 모듈이 없으므로 지도를 고르는 판 대신 할 일과 페이지를 새로 여는 단추를 둔다. */
function offerReload({ title, action }) {
  const panel = document.getElementById('overlay'), heading = document.createElement('h2'), retry = document.createElement('button');
  const worded = (made, text) => { made.dataset.say = text; made.textContent = say(text); return made; };
  worded(heading, title);
  retry.type = 'button';
  worded(retry, '다시 열기');
  retry.onclick = () => { allowReopen(); void openPage(location.href, globalThis, { reload: true }); };
  panel.replaceChildren(heading, retry);
  if (action) heading.after(worded(document.createElement('p'), action));
  panel.hidden = false;
}
// 요청으로 받지 않는 스크립트와 그림도 다 오면 온 것으로 친다. 끊은 요청도 여기에 적히므로 요청으로 받는 파일은 뺀다.
new PerformanceObserver(list => {
  if (list.getEntries().some(({ initiatorType }) => !['fetch', 'beacon'].includes(initiatorType))) arrived();
}).observe({ type: 'resource' });
// 막이 없는 화면은 지도 코드를 받는 동안만 여기서 살핀다. 그 뒤는 지도 자리의 판이 맡는다.
const quiet = boot || cover ? undefined : watchQuiet(stalled => stalled && offerReload(stalledMap));

let opening;
function open() {
  opening ??= expecting(import('./mapped/explorer.js')).then(({ startMappedExplorer }) => {
    quiet?.();
    // 첫 장면을 그리면 mapRecovery가 사라지므로 음악도 먼저 읽는다.
    const withMusic = window.top === window && !['still', 'measure', 'board'].some(name => configuration.has(name));
    const music = withMusic && takeMapMusic(history.state);
    // 붙이는 일은 한가할 때 하더라도 코드는 막을 걷기 전에 다 받는다.
    const playerCode = withMusic && import('../../game-mode/src/ui/music-player.js');
    // 정식 사운드트랙도 그때 함께 받는다. 첫 화면은 아래의 boot.audioReady 가 기다린다.
    startMappedExplorer(configuration, boot, cover, playerCode && playerCode.then(({ soundtrack }) => boot ? undefined : soundtrack()).catch(() => {}));
    // 지도의 pagehide가 전투 자리를 적은 뒤에 남긴다.
    if (window.top === window) addEventListener('pagehide', () => leaveState());
    if (withMusic) {
      let player, leaving;
      const snapshot = () => player ? player.snapshot() : music;
      // 탭을 숨기면 플레이어가 멈춘다. pagehide보다 먼저 숨긴 경우에는 멈추기 전 값을 쓴다.
      document.addEventListener('visibilitychange', () => {
        leaving = document.hidden && history.state?.mapRecovery ? snapshot() : undefined;
      }, true);
      addEventListener('pagehide', () => saveMapMusic(history.state, leaving ?? snapshot()));
      const mount = async () => {
        const { mountMusicPlayer } = await playerCode;
        player = mountMusicPlayer(document.querySelector('.stage'), {
          collapsed: true, bounded: true, recovery: music, recoverErrors: true
        });
        keepOnePanel(player);
        // 음악이 먼저 시작되면 나중에 열린 전투가 재생 알림을 놓친다.
        const scene = document.getElementById('scene');
        if (music && !scene.dataset.mode) {
          const ready = new MutationObserver(() => {
            if (!scene.dataset.mode) return;
            ready.disconnect();
            player.syncPlayback();
          });
          ready.observe(scene, { attributeFilter: ['data-mode'] });
        }
      };
      if (music || boot) {
        const mounted = mount();
        // 정식 사운드트랙도 로딩 화면에서 받아 둔다. 재생을 누른 뒤에는 새로 받지 않는다.
        if (boot) boot.audioReady = mounted.then(() => player.soundtrack());
        return mounted;
      }
      (window.requestIdleCallback ?? setTimeout)(mount);
    }
  });
  return opening;
}

if (configuration.get('scene') === 'illustration') await import('./illustration-main.js').then(quiet);
// 관리 화면에 담긴 게임 코스 편집(editor=argos)은 3D 지도 대신 도로 지도를 연다.
else await (configuration.get('editor') === 'argos' && window.top !== window ? expecting(import('./battle/course-editor.js')).then(({ openCourseEditor }) => { quiet?.(); return openCourseEditor(configuration); }) : open()).catch(error => {
  console.error(error);
  if (shouldReload(error)) return reloadInFront();
  quiet?.();
  cover?.close();
  const failure = openFailure(error);
  if (boot) return boot.failed(failure);
  offerReload(failure);
  tellFailure('map_failed');
});
