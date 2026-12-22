import { mix, mixChanges, setMute, setVolume } from '../../../game-mode/src/audio/mix.js';

let dialog;

export function openSoundSettings() {
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'map-sound';
    dialog.setAttribute('aria-labelledby', 'map-sound-title');
    dialog.innerHTML = `
      <header><h2 id="map-sound-title">소리</h2><button type="button" autofocus>닫기</button></header>
      ${[['music', '음악'], ['sfx', '효과음']].map(([kind, name]) => `
        <div class="sound-row" data-kind="${kind}">
          <label for="map-volume-${kind}">${name}</label>
          <output for="map-volume-${kind}"></output>
          <input id="map-volume-${kind}" type="range" min="0" max="100">
          <button type="button"></button>
        </div>`).join('')}`;
    for (const row of dialog.querySelectorAll('.sound-row')) {
      const kind = row.dataset.kind, muteKey = kind + 'Mute';
      const range = row.querySelector('input'), value = row.querySelector('output'), mute = row.querySelector('button');
      const label = row.querySelector('label').textContent;
      const sync = () => {
        range.value = Math.round(mix[kind] * 100);
        value.value = range.value + '%';
        mute.textContent = mix[muteKey] ? '켜기' : '끄기';
        mute.setAttribute('aria-label', label + ' ' + mute.textContent);
      };
      range.addEventListener('input', () => setVolume(kind, range.valueAsNumber / 100, false));
      // 터치 화면에서 change 가 오지 않아도 손을 떼는 때에 저장한다.
      for (const type of ['change', 'pointerup', 'blur']) range.addEventListener(type, () => setVolume(kind, range.valueAsNumber / 100));
      mute.addEventListener('click', () => setMute(kind, !mix[muteKey]));
      mixChanges.addEventListener('change', sync);
      sync();
    }
    dialog.querySelector('header button').addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', event => event.stopPropagation());
    document.body.append(dialog);
  }
  if (!dialog.open) dialog.showModal();
}
