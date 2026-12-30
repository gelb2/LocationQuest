import { watchQuiet } from '../../../game-mode/src/arrivals.js';
import { relabel, say } from './copy/index.js';
import { battleTongue } from './copy/tongue.js';
import { stalledCover } from './opening-words.js';
import { allowReopen, openPage } from './entry-pass.js';

export const worded = (element, text) => { element.dataset.say = text; element.textContent = say(text); };
export const openAgain = () => { allowReopen(); void openPage(location.href, globalThis, { reload: true }); };

export const phases = {
  map: '서울 지도를 불러오는 중',
  battle: '전투와 효과음을 준비하는 중',
  page: '3D 지도 여는 중',
  models: '모형과 효과음을 준비하는 중',
  scene: '첫 장면을 그리는 중',
  gpu: '그래픽 준비를 마치는 중',
};

/** 로딩 막을 덮은 동안 받던 파일이 멈추면 안내와 다시 시도 단추를 보인다. 받던 것은 그대로 두고, 다시 오면 거둔다. 첫 화면, 탐색, 전투의 막 모두 고른 언어로 적는다. 돌려준 함수를 부르면 그만 살핀다. */
export function watchLine(screen) {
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

export function coverLoading(battle, over = false) {
  const source = document.getElementById('loading-template')?.content.firstElementChild;
  const screen = !over && document.getElementById('boot') || source?.cloneNode(true);
  if (!screen) return;
  const phase = screen.querySelector('.boot-phase'), counts = screen.querySelector('.boot-counts');
  const retry = screen.querySelector('.boot-retry');
  worded(phase, phases[battle ? 'battle' : 'page']);
  relabel(screen);
  retry.addEventListener('click', openAgain);
  const unwatch = watchLine(screen);
  if (!over) document.body.dataset.boot = '';
  if (!screen.isConnected) document.body.append(screen);
  let open = true;
  return {
    phase(key, amount) {
      if (phases[key]) worded(phase, phases[key]);
      if (amount) this.count(key, amount);
    },
    count(key, { total, done }) {
      const row = counts.querySelector('[data-work="' + key + '"]');
      if (!row) return;
      const meter = row.querySelector('progress');
      meter.max = total;
      meter.value = done;
      row.querySelector('span').textContent = done + ' / ' + total + (key === 'tiles' ? 'MB' : '');
      counts.hidden = false;
    },
    close() {
      if (!open) return;
      open = false;
      unwatch();
      screen.remove();
      if (!over) delete document.body.dataset.boot;
    },
  };
}
