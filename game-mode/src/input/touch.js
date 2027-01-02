// 터치 조작(태블릿·휴대폰). 왼손 가상 스틱으로 주행, 오른손은 화면 드래그로 조준·시점(input/pointer.js),
// 오른쪽 아래 버튼으로 주포·미사일·부포 발사를 동시에 한다. 손가락마다 포인터 번호가 달라 서로 간섭하지 않는다.
// 스틱은 키보드 W·A·S·D 와 같은 keys 를 쓰고, 버튼은 키보드 Space·Q·F·T 와 같은 함수를 부른다.
import { late } from '../late.js';
import { audio } from '../audio/index.js';
import { keys, setMainAutoAim } from '../ui/panel.js';
import { fireSalvo, fireTurretMissilePod } from '../weapons/guns.js';
import { fireSecondaryWeapons } from '../weapons/secondary-port.js';
import { driveKeys } from './drive-keys.js';
import { heldTrigger } from './held-trigger.js';
import { inputMode } from './mode.js';
import { boxOf, screenWidth } from '../landscape.js';
import { touchPad } from '../../../game-map/src/battle/touch-pad.js';
import { openIcons } from '../../../game-map/src/shared/icons.js';

const battle = document.body.matches('[data-battle], [data-battle-setup]');
const activeBattle = () => !battle || document.body.hasAttribute('data-battle');
const root = document.createElement('div');
root.id = 'touch-ui';
root.innerHTML = `
  <div id="stick-zone" data-say-label="주행 조작" aria-label="주행 조작"><div id="stick-base"><div id="stick-knob"></div></div></div>
  <div id="fire-pad">${battle ? touchPad : `
      <button type="button" class="tbtn tbtn-main" data-touch="main">주포</button>
      <button type="button" class="tbtn" data-touch="pod"><span>미사일</span></button>
      <button type="button" class="tbtn" data-touch="sec">부포</button>
      <button type="button" class="tbtn tbtn-auto" data-touch="auto">자동조준</button>`}
  </div>
  ${battle ? '' : `<div id="zoom-pad">
    <button type="button" class="tbtn tbtn-small" data-touch="zoom-in" data-say-label="확대" aria-label="확대">＋</button>
    <button type="button" class="tbtn tbtn-small" data-touch="zoom-out" data-say-label="축소" aria-label="축소">－</button>
  </div>
  <button type="button" id="panel-toggle" class="tbtn tbtn-small">패널</button>`}`;
document.body.appendChild(root);
if (battle) openIcons();

const $ = sel => root.querySelector(sel);
const zone = $('#stick-zone'), base = $('#stick-base'), knob = $('#stick-knob');
let radius = 56;                 // 스틱 반지름(px)
const DEAD = 0.38;                 // 이 비율을 넘으면 그 방향 키가 눌린 것으로 본다
let stickId = null, cx = 0, cy = 0;

const drive = driveKeys(keys);
/** 스틱이 누른 방향만 바꾼다. 외장 키보드로 누른 방향은 남는다. */
function setKeys(vx, vy) {
  drive.set('w', 'stick', vy < -DEAD); drive.set('s', 'stick', vy > DEAD);
  drive.set('a', 'stick', vx < -DEAD); drive.set('d', 'stick', vx > DEAD);
}
function driveStarted() {
  audio.ensureDriveAudio();
  if (late.demoCruise) { late.demoCruise = false; document.getElementById('btn-drive').classList.remove('active'); }
}
function stickMove(e) {
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const len = Math.hypot(dx, dy);
  if (len > radius) { dx = dx / len * radius; dy = dy / len * radius; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  setKeys(dx / radius, dy / radius);
}
function stickEnd() {
  stickId = null; setKeys(0, 0);
  base.classList.remove('on'); knob.style.transform = '';
}
zone.addEventListener('pointerdown', e => {
  if (!activeBattle()) return;
  if (stickId !== null) return;
  e.preventDefault();
  stickId = e.pointerId; zone.setPointerCapture(e.pointerId);
  const r = boxOf(zone);
  if (battle) radius = base.offsetWidth / 2;
  // 스틱 중심은 처음 짚은 곳(영역 안쪽으로 맞춤)
  cx = Math.min(Math.max(e.clientX, r.left + radius + 8), r.right - radius - 8);
  cy = Math.min(Math.max(e.clientY, r.top + radius + 8), r.bottom - radius - 8);
  base.style.left = (cx - r.left) + 'px'; base.style.top = (cy - r.top) + 'px';
  base.classList.add('on');
  driveStarted(); stickMove(e);
});
zone.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(type, e => { if (e.pointerId === stickId) stickEnd(); });

// 발사 버튼: 누르는 순간 한 번. 주포는 누르고 있으면 프레임마다 확인해 재장전이 끝나는 즉시 이어 쏜다(자동 사격과 같다).
const pressed = new Map();
const zoom = f => { late.tgtDist = Math.max(9, Math.min(185, late.tgtDist * f)); };
const mainTrigger = heldTrigger(fireSalvo), mainButton = $('.tbtn-main');
export const stepMainTrigger = mainTrigger.step;
/** 전투가 멈추거나 끝나면 주포 단추를 놓은 것으로 친다. */
export function releaseMain() { mainTrigger.letGo(); mainButton.classList.remove('down'); }
const actions = {
  main: { down: fireSalvo, hold: mainTrigger },
  pod: { down: fireTurretMissilePod },
  sec: { down: fireSecondaryWeapons, repeat: 420 },
  target: { down: () => window.dispatchEvent(new Event('lq:next-target')) },
  auto: { down: () => setMainAutoAim(!late.mainAutoAim) },
  'zoom-in': { down: () => zoom(0.8), repeat: 140 },
  'zoom-out': { down: () => zoom(1.25), repeat: 140 },
};
for (const btn of root.querySelectorAll('[data-touch]')) {
  const act = actions[btn.dataset.touch];
  if (!act) continue;
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    btn.setPointerCapture(e.pointerId);
    btn.classList.add('down');
    act.down();
    if (act.hold) act.hold.press(e.pointerId);
    else if (act.repeat) pressed.set(e.pointerId, setInterval(act.down, act.repeat));
  });
  if (battle) btn.addEventListener('click', e => { if (e.detail === 0) act.down(); });
  const up = e => {
    btn.classList.remove('down');
    clearInterval(pressed.get(e.pointerId)); pressed.delete(e.pointerId);
    act.hold?.lift(e.pointerId);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(type, up);
}
// 창을 벗어나면 손을 뗀 신호가 오지 않는 때가 있다. 스틱과 이어 쏘던 단추를 놓는다.
const letAllGo = () => {
  stickEnd();
  for (const firing of pressed.values()) clearInterval(firing);
  pressed.clear();
  mainTrigger.letGo();
  for (const btn of root.querySelectorAll('.tbtn.down')) btn.classList.remove('down');
};
window.addEventListener('blur', letAllGo);
window.addEventListener('visibilitychange', () => { if (document.hidden) letAllGo(); });
if (!battle) {
  const autoBtn = $('.tbtn-auto');
  setInterval(() => autoBtn.classList.toggle('active', !!late.mainAutoAim), 300);

  const body = document.body;
  body.dataset.panel = inputMode.device === 'tablet' && screenWidth() >= 1000 ? 'open' : 'closed';
  $('#panel-toggle').addEventListener('click', () => { body.dataset.panel = body.dataset.panel === 'open' ? 'closed' : 'open'; });
  $('#panel-toggle').addEventListener('pointerdown', e => e.stopPropagation());
}
// 스틱을 짚고 있을 때만 놓는다. 키보드로 달리며 마우스로 누르면 누른 키가 남아야 한다.
inputMode.onChange(kind => { if (kind !== 'touch' && stickId !== null) stickEnd(); });
