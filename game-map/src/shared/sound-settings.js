import { exploreSound, mix, mixChanges, setExploreSound, setMute, setVolume } from '../../../game-mode/src/audio/mix.js';
import { mountLicenses } from './license-panel.js';
import { relabel, say } from './copy/index.js';

let dialog;

/** 한 줄의 켬·끔. 탐색에서는 사이트의 스피커 단추로 끈 것도 꺼짐이고, 켜면 둘 다 켠다. */
export function soundRow(kind, battle) {
  const muted = mix[kind + 'Mute'] || kind === 'sfx' && !battle && !exploreSound();
  return { muted, toggle() {
    setMute(kind, !muted);
    if (muted && kind === 'sfx' && !exploreSound()) setExploreSound(true);
  } };
}

export function openSoundSettings() {
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'map-sound';
    dialog.setAttribute('aria-labelledby', 'map-sound-title');
    dialog.innerHTML = `
      <header>
        <button type="button" data-settings data-say="뒤로" hidden></button>
        <h2 id="map-sound-title" data-say="설정"></h2>
        <button type="button" data-close data-say="닫기" autofocus></button>
      </header>
      <div class="settings-body">
      ${[['music', '음악'], ['sfx', '효과음']].map(([kind, name]) => `
        <div class="sound-row" data-kind="${kind}">
          <label for="map-volume-${kind}" data-say="${name}"></label>
          <output for="map-volume-${kind}"></output>
          <input id="map-volume-${kind}" type="range" min="0" max="100">
          <button type="button"></button>
        </div>`).join('')}
        <button type="button" data-licenses data-say="오픈소스라이선스"></button>
      </div>
      <section class="license-page" aria-labelledby="map-sound-title" tabindex="0" hidden></section>`;
    dialog.dataset.tongue = '';
    relabel(dialog);
    for (const row of dialog.querySelectorAll('.sound-row')) {
      const kind = row.dataset.kind, state = () => soundRow(kind, document.body.hasAttribute('data-battle'));
      const range = row.querySelector('input'), value = row.querySelector('output'), mute = row.querySelector('button');
      const label = row.querySelector('label');
      const sync = () => {
        range.value = Math.round(mix[kind] * 100);
        value.value = range.value + '%';
        mute.textContent = say(state().muted ? '켜기' : '끄기');
        mute.setAttribute('aria-label', label.textContent + ' ' + mute.textContent);
      };
      range.addEventListener('input', () => setVolume(kind, range.valueAsNumber / 100, false));
      // 터치 화면에서 change 가 오지 않아도 손을 떼는 때에 저장한다.
      for (const type of ['change', 'pointerup', 'blur']) range.addEventListener(type, () => setVolume(kind, range.valueAsNumber / 100));
      mute.addEventListener('click', () => state().toggle());
      for (const type of ['change', 'explore']) mixChanges.addEventListener(type, sync);
      dialog.addEventListener('lq:open', sync);
      addEventListener('lq:language', sync);
      sync();
    }
    mountLicenses(dialog);
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('close', () => document.body.removeAttribute('data-sound-open'));
    document.body.append(dialog);
  }
  document.body.setAttribute('data-sound-open', '');
  dialog.dispatchEvent(new Event('lq:open'));
  if (!dialog.open) dialog.showModal();
}
