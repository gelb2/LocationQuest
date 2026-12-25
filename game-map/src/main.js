// 정본: [그래픽 렌더링](../../design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](../../design/RENDERING-STRATEGY-CANON.md)
import { coverLoading, firstScreen, keepLoadingScreen, mountBoot } from './boot.js';
import { openLanguage, say } from './shared/copy/index.js';
import { claimPage, leaveState, returnState } from './mapped/fresh-page.js';
import { returnBattle } from './battle/on-page/kept.js';
import { oneMode } from './mapped/one-mode.js';
import { openFailure, reloadInFront, shouldReload, tellFailure, watchScripts } from './mapped/open-failure.js';
import { saveMapMusic, takeMapMusic } from '../../game-mode/src/ui/music-recovery.mjs';
import { openLandscape } from '../../game-mode/src/landscape.js';
import { keepOnePanel } from './battle/panels.js';

if (window.top === window) {
  watchScripts();
  returnState();
  if (returnBattle(window, navigator.standalone === true || matchMedia('(display-mode: standalone)').matches)) tellFailure('page_closed');
  claimPage(document);
}
const configuration = new URLSearchParams(location.search);
const boot = firstScreen(location.pathname, configuration) ? mountBoot() : undefined;
// 다른 페이지 안에 끼운 지도와 촬영용 지도는 돌리지 않는다.
const whole = window.top === window && !configuration.has('still') && !configuration.getAll('view').includes('board') && configuration.get('scene') !== 'illustration';
if (whole || configuration.has('battle')) openLandscape(whole);
else delete document.documentElement.dataset.landscape;
document.body.dataset.entryReady = '';
// 첫 화면과 탐색의 글은 고른 언어로 적는다. 네 언어는 여기서 함께 받는다.
if (configuration.get('scene') !== 'illustration') openLanguage();
if (boot) {
  configuration.set('city', 'seoul');
  configuration.set('region', 'yongsan');
  configuration.set('view', '3d');
} else if (document.body.hasAttribute('data-boot')) {
  keepLoadingScreen();
  delete document.body.dataset.boot;
}
// 전투와 터치 기기의 3D 지도는 모듈을 받기 전부터 로딩 막으로 덮는다. 덮지 않으면 빈 지도와 아직 눌리지 않는 단추가 먼저 보인다.
const fighting = configuration.has('battle');
const cover = !boot && whole && (fighting || oneMode() && configuration.get('view') === '3d') ? coverLoading(fighting) : undefined;

let opening;
function open() {
  opening ??= import('./mapped/explorer.js').then(({ startMappedExplorer }) => {
    // 첫 장면을 그리면 mapRecovery가 사라지므로 음악도 먼저 읽는다.
    const withMusic = window.top === window && !['still', 'measure', 'board'].some(name => configuration.has(name));
    const music = withMusic && takeMapMusic(history.state);
    startMappedExplorer(configuration, boot, cover);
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
        const { mountMusicPlayer } = await import('../../game-mode/src/ui/music-player.js');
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

if (configuration.get('scene') === 'illustration') await import('./illustration-main.js');
else await open().catch(error => {
  console.error(error);
  if (shouldReload(error)) return reloadInFront();
  cover?.close();
  const failure = openFailure(error);
  if (boot) return boot.failed(failure);
  // 단추를 맡은 모듈이 없으므로 지도를 고르는 판 대신 할 일과 페이지를 새로 여는 단추를 둔다.
  const panel = document.getElementById('overlay'), title = document.createElement('h2'), retry = document.createElement('button');
  const worded = (made, text) => { made.dataset.say = text; made.textContent = say(text); return made; };
  worded(title, failure.title);
  retry.type = 'button';
  worded(retry, '다시 열기');
  retry.onclick = () => location.reload();
  panel.replaceChildren(title, retry);
  if (failure.action) title.after(worded(document.createElement('p'), failure.action));
  panel.hidden = false;
  tellFailure('map_failed');
});
