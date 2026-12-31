// 지도 전투 표시와 시험실이 쓰는 원본 요소를 함께 둔다.
import page from '../../../game-mode/index.html?raw';
import { restoreHints } from './hints.js';
import { relabel } from '../shared/copy/index.js';
import { icon, openIcons } from '../shared/icons.js';
import { padState } from './touch-pad.js';
import '../../../game-mode/style.css';
import './battle.css';
import './debrief.css';
import './keys.css';

/** 지도의 보안 정책은 문서 안의 style 속성을 막는다. 속성을 떼고 같은 값을 스크립트로 적는다. */
export function ownStyles(root) {
  for (const element of root.querySelectorAll('[data-style]')) { element.style.cssText = element.dataset.style; delete element.dataset.style; }
}
const slots = count => '<i><b></b></i>'.repeat(count);
const display = `
  <div id="battle-display">
    <div id="battle-log"></div>
    <div id="battle-ticker"></div>
    <div id="battle-feeds"><output id="battle-meter" aria-label="FPS" aria-live="off" hidden></output><div id="battle-map"></div><div id="battle-cam"></div></div>
    <div class="field-status"><span id="battle-round" role="status" hidden></span><div role="status"><button type="button" id="battle-unread" data-say="새 문건 갱신 - 열람기록 확인 요망" hidden></button></div><strong id="battle-helm"></strong><span id="battle-destination" hidden>
      <span class="battle-spot"><span class="battle-current"><strong class="battle-prior" aria-hidden="true"></strong><strong class="battle-here"></strong></span>
      <span class="battle-scan" data-say="· 스캔 중" hidden></span></span>
      <span class="battle-way"><span class="battle-next" hidden><svg viewBox="0 0 16 10" aria-hidden="true"><path d="M1 5h13m-4-4 4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><span class="battle-goal"></span><span class="battle-range"></span></span><span class="battle-final" hidden></span></span>
    </span></div>
    <div id="battle-hints"><button type="button" id="battle-pause" data-say-label="멈춤"><kbd>ESC</kbd>${icon('pause', 'halt-stop')}${icon('resume', 'halt-go')}<b data-say="멈춤"></b></button><span id="battle-hint-command" data-hint="command"><kbd>TAB</kbd> <b data-say="명령 열기"></b></span><span id="battle-hint-target" data-hint="target"><kbd>R</kbd> <b data-say="표적 전환"></b></span></div>
    <div id="battle-ammo">
      <div id="battle-main" data-say-label="주포 장전">${slots(3)}<kbd>SPACE</kbd></div>
      <div id="battle-pod" data-say-label="미사일 장전">${slots(4)}<kbd>Q</kbd></div>
    </div>
  </div>
  <div id="battle-breach" hidden></div>`;

export function openHud(canvas, city) {
  const body = page.slice(page.indexOf('<body>') + 6, page.indexOf('<script')).replace(/<canvas[^>]*><\/canvas>/, '').replaceAll(' style="', ' data-style="');
  const hud = document.createElement('div');
  hud.id = 'battle-hud'; hud.dataset.tongue = '';
  hud.innerHTML = body + display;
  ownStyles(hud);
  restoreHints(hud);
  document.body.append(hud);
  openIcons();
  relabel();
  document.body.dataset.battleSetup = '';
  canvas.id = 'gl';
  // 지도가 열릴 때까지 로딩 문구만 보인다.
  hud.hidden = true;
  return {
    show() {
      hud.hidden = false;
      delete document.body.dataset.battleSetup;
      document.body.dataset.battle = city.id;
    },
    hide() {
      hud.hidden = true;
      document.getElementById('lab')?.classList.remove('open');
      for (const key of ['battle', 'battleIdle', 'battleLab', 'battleSetup']) delete document.body.dataset[key];
    },
    destroy() { this.hide(); hud.remove(); },
  };
}

export function ammoDisplay(barrels, late) {
  const main = document.querySelectorAll('#battle-main b'), pod = document.querySelectorAll('#battle-pod b');
  const pad = padState();
  const shown = new Int8Array(7).fill(-1);
  function fill(cell, index, percent) {
    if (shown[index] === percent) return;
    shown[index] = percent;
    cell.style.width = percent + '%';
  }
  return () => {
    // 손가락 화면은 아래 칸을 감추고 조작 단추의 호로 보인다. 보이는 쪽만 적는다.
    if (document.body.dataset.input === 'touch') return pad(barrels, late.podMissileGauge);
    for (let i = 0; i < main.length; i++) fill(main[i], i, Math.round(100 * (1 - barrels[i].recoil)));
    for (let i = 0; i < pod.length; i++) fill(pod[i], i + main.length, Math.round(100 * Math.max(0, Math.min(1, late.podMissileGauge - i))));
  };
}
