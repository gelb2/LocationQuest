import { mountIdle } from '../shared/idle.js';
import { openSoundSettings } from '../shared/sound-settings.js';
import { languageKeys, say } from '../shared/copy/index.js';
import { battleStorage } from '../shared/storage.js';

const icons = {
  'zoom-in': 'M12 5v14M5 12h14',
  'zoom-out': 'M5 12h14',
  reset: 'M4 11a8 8 0 1 1 2.4 6M4 11V5m0 6h6',
  locate: 'M12 2v4m0 12v4M2 12h4m12 0h4M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  'close-view': 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  '2d': 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
  '3d': 'm12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 9 8-4.5M12 12 4 7.5m8 4.5v9',
};

export function mountExploreChrome(stage, panel) {
  const life = new AbortController(), { signal } = life;
  document.body.dataset.explore = '';
  const title = stage.querySelector('.stage-title h1');
  const name = document.createElement('button');
  name.type = 'button';
  name.className = 'place-name';
  name.setAttribute('aria-controls', panel.id);
  title.replaceChildren(name);
  const picker = panel.querySelector('.area-picker');
  const cities = stage.querySelector('.cities');
  if (cities) picker.append(cities);
  const sound = document.createElement('button');
  sound.type = 'button';
  sound.className = 'place-sound';
  sound.dataset.say = '설정'; sound.textContent = say('설정');
  sound.setAttribute('aria-haspopup', 'dialog');
  sound.addEventListener('click', openSoundSettings, { signal });
  // 설정 옆에서 언어를 고른다.
  const row = document.createElement('div');
  row.className = 'place-settings';
  row.append(sound, languageKeys('place-tongues', signal, battleStorage()));
  picker.after(row);
  stage.dataset.tongue = panel.dataset.tongue = '';
  const tools = stage.querySelector('.tools');
  tools.append(...stage.querySelectorAll('.modes button'));
  for (const button of tools.querySelectorAll('button:not(#light)')) {
    const label = button.getAttribute('aria-label') ?? button.textContent;
    button.dataset.sayLabel = label;
    button.setAttribute('aria-label', say(label));
    delete button.dataset.say;
    button.dataset.tip = '';
    button.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[button.id || button.dataset.mode]}"/></svg>`;
  }
  // 실패 메시지와 위치 확인 결과는 패널에 있는 상태 줄을 그대로 쓴다.
  function open(show, focus = false) {
    panel.hidden = !show;
    document.body.toggleAttribute('data-places-open', show);
    name.setAttribute('aria-expanded', String(show));
    if (focus) (show ? panel.querySelector('.place-close') : name).focus({ preventScroll: true });
  }
  open(false);
  const course = document.getElementById('course-now');
  if (course) {
    const mark = () => document.body.toggleAttribute('data-course-open', !course.hidden);
    const observer = new MutationObserver(mark);
    observer.observe(course, { attributes: true, attributeFilter: ['hidden'] });
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    mark();
  }
  // 손가락이나 펜으로 길게 눌러도 브라우저의 복사·저장 메뉴를 띄우지 않는다. 글을 쓰는 칸은 그대로 둔다.
  document.addEventListener('contextmenu', event => {
    const finger = event.pointerType ? event.pointerType !== 'mouse' : matchMedia('(pointer: coarse)').matches;
    if (finger && !event.target.closest?.('input:not([type=range]), textarea, [contenteditable]')) event.preventDefault();
  }, { signal });
  name.onclick = event => open(panel.hidden, event.detail === 0);
  panel.querySelector('.place-close').onclick = () => open(false, true);
  document.addEventListener('keydown', event => {
    if (event.code === 'Escape' && !panel.hidden && !document.body.hasAttribute('data-battle')) {
      event.preventDefault();
      open(false, panel.contains(document.activeElement));
    }
  }, { signal });
  const idle = mountIdle({
    hud: panel, attribute: 'data-explore-idle', controls: '.tools, #timeline',
    zones: '.tools, #timeline, .trail-panel, .place-name, #course-now',
    watched: { body: ['data-boot'], hud: ['hidden'] },
    open: () => !panel.hidden || document.body.hasAttribute('data-boot'),
  });
  idle.start();
  return { name, picker, open, wake: idle.wake, dispose() { life.abort(); idle.dispose(); } };
}
