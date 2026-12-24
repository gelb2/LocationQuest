// 정본: [수동 전술 지정 타격](../../../game-mode/README.md#수동-전술-지정-타격)
// 타격 단추와 숫자 키, 지면 조준. 조준 원은 게임 화면을 다 그린 뒤의 선(ink.js)에 함께 그려 물체와 드로우콜을 더하지 않는다.
import { Vector3 } from 'three';
import { boxOf, screenHeight, screenWidth } from '../../../game-mode/src/landscape.js';
import { strikes } from './breach.js';
import { icon } from '../shared/icons.js';
import { relabel } from '../shared/copy/index.js';
import { ink } from './ink.js';
import { breachStep, breachText } from './breach-label.js';

const reach = 320, corners = 48, tapMoves = 10;
const spot = new Vector3(), ray = new Vector3(), point = new Vector3(), origin = new Vector3();
const digits = strikes.map((_, i) => 'Digit' + (i + 1));

/** 화면의 한 점(-1~1)이 닿는 지면. 하늘이나 320m 밖이면 false 다. 건물에 닿으면 그 자리의 땅이다. */
export function groundUnder(field, camera, x, y, out) {
  camera.getWorldPosition(origin);
  ray.set(x, y, .5).unproject(camera).sub(origin).normalize();
  const away = field.march(origin, ray, reach, 2);
  if (!(away < Infinity)) return false;
  out.copy(origin).addScaledVector(ray, away);
  out.y = field.land(out.x, out.z);
  return true;
}

export function mountBreach({ field, breach, camera, canvas, hud = document.getElementById('battle-hud') }) {
  const scope = new AbortController(), { signal } = scope;
  const root = document.getElementById('battle-breach');
  root.innerHTML = `<button type="button" class="breach-tool" data-say-label="도구" aria-expanded="false" aria-controls="battle-strikes">${icon('tools')}<b data-say="도구"></b></button>`
    + '<div class="breach-gauge" role="meter" aria-label="Breach" aria-valuemin="0" aria-valuemax="100"><span aria-hidden="true"></span></div>'
    + '<div class="breach-keys" id="battle-strikes" hidden>'
    + strikes.map(({ label, name }, i) => `<button type="button" data-say-label="${label}" hidden>${icon(name)}<kbd>${i + 1}</kbd><b data-say="${label}"></b><small></small></button>`).join('')
    + '</div>';
  relabel(root);
  const tool = root.querySelector('.breach-tool'), keys = root.querySelector('.breach-keys');
  const buttons = [...keys.querySelectorAll('button')], costs = buttons.map(button => button.querySelector('small'));
  const meter = root.querySelector('.breach-gauge'), number = meter.querySelector('span');
  const shownText = strikes.map(() => ''), shownState = new Int8Array(strikes.length).fill(-1);
  let label = '', step = -1, since = 0;
  let shown = -1, any = false, x = 0, y = 0, placed = false, over = false, finger, fromX = 0, fromY = 0, touching = 0, swallow = false;

  /** 타격 단추를 펴고 접는다. 접으면 조준하던 타격은 취소한다. */
  function unfold(open) {
    keys.hidden = !open;
    hud.toggleAttribute('data-tools', open);
    tool.setAttribute('aria-expanded', String(open));
    if (!open) breach.cancel();
  }
  tool.addEventListener('click', event => {
    unfold(keys.hidden);
    if (event.detail) tool.blur();
  }, { signal });

  buttons.forEach((button, i) => button.addEventListener('click', event => {
    breach.press(i);
    // 마우스로 누른 단추에 초점이 남으면 다음 스페이스가 주포 대신 단추를 누른다.
    if (event.detail) button.blur();
  }, { signal }));

  const typing = event => event.target.closest?.('input,textarea,select,[contenteditable]');
  const covered = () => hud.hidden || hud.hasAttribute('data-command') || field.readingArchive
    || document.querySelector('#battle-navigation[open], #map-sound[open], #battle-debrief[data-modal]');
  addEventListener('keydown', event => {
    if (covered() || event.altKey || event.metaKey || event.ctrlKey || event.isComposing || typing(event)) return;
    if (event.code === 'Escape') {
      if (event.repeat || !breach.cancel()) return;
      event.preventDefault(); event.stopImmediatePropagation();
      return;
    }
    const i = digits.indexOf(event.code);
    if (i < 0 || event.repeat || event.shiftKey || !breach.built(i)) return;
    event.preventDefault();
    breach.press(i);
  }, { capture: true, signal });

  function aimAt(event) {
    const box = boxOf(canvas);
    x = (event.clientX - box.left) / box.width * 2 - 1;
    y = 1 - (event.clientY - box.top) / box.height * 2;
    placed = true;
  }
  const take = event => { event.preventDefault(); event.stopImmediatePropagation(); };
  // 조준하는 동안 지도를 누르면 발동이다. 한 손가락을 끌거나 두 손가락을 쓰면 시점 조작으로 넘긴다.
  addEventListener('pointerdown', event => {
    swallow = false;
    if (event.target !== canvas || breach.aiming < 0) return;
    if (event.pointerType !== 'touch') {
      take(event);
      swallow = true;
      if (event.button === 2) breach.cancel();
      else if (event.button === 0) { aimAt(event); shoot(); }
      return;
    }
    touching++;
    finger = touching === 1 ? event.pointerId : undefined;
    fromX = event.clientX; fromY = event.clientY;
  }, { capture: true, signal });
  addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch') { aimAt(event); over = event.target === canvas; }
    else if (event.pointerId === finger && Math.hypot(event.clientX - fromX, event.clientY - fromY) > tapMoves) finger = undefined;
  }, { capture: true, passive: true, signal });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, event => {
    if (event.pointerType !== 'touch') { if (swallow && event.target === canvas) event.stopImmediatePropagation(); return; }
    touching = Math.max(0, touching - 1);
    if (event.pointerId !== finger) return;
    finger = undefined;
    if (type === 'pointerup') { aimAt(event); shoot(); }
  }, { capture: true, signal });
  addEventListener('contextmenu', event => { if (swallow && event.target === canvas) event.preventDefault(); }, { capture: true, signal });
  addEventListener('blur', () => { finger = undefined; touching = 0; }, { signal });

  function shoot() { if (breach.aiming >= 0 && groundUnder(field, camera, x, y, spot)) breach.fire(spot); }

  /** 지면에 붙은 얇은 원 하나. 터치는 짚기 전까지 화면 가운데를 가리킨다. */
  function ring() {
    if (document.body.dataset.input === 'touch') { x = y = 0; }
    else if (!placed || !over) return;
    if (!groundUnder(field, camera, x, y, spot)) return;
    const { radius } = breach, wide = screenWidth() / 2, tall = screenHeight() / 2;
    ink.pen('#ffa24a', 1.5, .95);
    let open = false;
    for (let i = 0; i <= corners; i++) {
      const turn = i / corners * Math.PI * 2, px = spot.x + Math.cos(turn) * radius, pz = spot.z + Math.sin(turn) * radius;
      point.set(px, field.land(px, pz) + .3, pz).applyMatrix4(camera.matrixWorldInverse);
      if (point.z > -1) { open = false; continue; }
      point.applyMatrix4(camera.projectionMatrix);
      const sx = (point.x + 1) * wide, sy = (1 - point.y) * tall;
      if (open) ink.lineTo(sx, sy);
      else { ink.moveTo(sx, sy); open = true; }
    }
  }
  return {
    /** 전투에 들어올 때마다 접힌 채로 시작한다. */
    show(on) { root.hidden = !on; unfold(false); },
    /** 카메라와 적 표시가 정해진 뒤 부른다. 바뀐 값만 적는다. */
    draw(now = performance.now()) {
      const gauge = Math.floor(breach.gauge);
      if (gauge !== shown) {
        // 100%를 쓰고 내려오면 바퀴를 처음부터 돈다.
        if (shown < 0 || shown >= 100) since = now;
        shown = gauge;
        label = `Breach ${gauge}%`;
        step = -1;
        meter.setAttribute('aria-valuenow', gauge);
      }
      const next = gauge >= 100 ? label.length : breachStep(now - since, label.length);
      if (next !== step) number.textContent = breachText(step = next, label);
      let live = false;
      for (let i = 0; i < strikes.length; i++) {
        const built = breach.built(i), left = built ? Math.ceil(breach.left(i)) : 0, ready = breach.ready(i);
        const state = !built ? 0 : breach.aiming === i ? 4 : ready ? 2 : left > 0 ? 3 : 1;
        live ||= state > 1;
        if (state !== shownState[i]) {
          shownState[i] = state;
          const button = buttons[i];
          button.hidden = state === 0;
          button.classList.toggle('target-ready', state === 2 || state === 4);
          button.classList.toggle('active', state === 3);
          button.setAttribute('aria-pressed', String(state === 4));
          button.setAttribute('aria-disabled', String(state === 1 || state === 3));
        }
        const text = left >= 60 ? '1:00' : left > 0 ? `0:${left < 10 ? '0' : ''}${left}` : strikes[i].cost + '%';
        if (text !== shownText[i]) costs[i].textContent = shownText[i] = text;
      }
      if (live !== any) root.toggleAttribute('data-live', any = live);
      if (breach.aiming >= 0) ring();
    },
    dispose() { scope.abort(); root.hidden = true; root.replaceChildren(); },
  };
}
