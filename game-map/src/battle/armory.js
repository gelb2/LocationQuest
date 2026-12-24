// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 전투의 장면·카메라를 그대로 쓰는 무장고. 왼쪽은 전차, 오른쪽은 장착과 무기 값이다. 화면 요소와 듣는 것은 mountArmory 에서 한 번 만든다.
import * as THREE from 'three';
import { OWN_LIMIT, SECONDARY_IDS, WEAPON_CATALOG } from '../../../game-mode/src/weapons/catalog.js';
import { boxOf } from '../../../game-mode/src/landscape.js';
import { relabel, say } from '../shared/copy/index.js';
import './armory.css';

const goal = new THREE.Vector3(), look = new THREE.Vector3(), savedPosition = new THREE.Vector3(), savedTarget = new THREE.Vector3(), savedTurn = new THREE.Quaternion();
const lift = 3, fixed = ['main', 'pod'];
const roes = [['ground', '대지'], ['air', '대공'], ['both', '복합']];
const fields = [
  ['공격력', w => w.damage, '', undefined, '발당'], ['DPS', w => w.dps], ['살상반경', w => w.blastRadiusM, 'm'], ['유효 사거리', w => w.maxRangeM, 'm', w => w.minRangeM],
  ['탄속', w => w.muzzleSpeed, 'm/s'], ['연사력', w => w.rpm, 'RPM'], ['선회속도', w => w.slewDeg, '°/s'],
];

const element = (tag, className, parent) => {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (tag === 'button') made.type = 'button';
  parent?.append(made);
  return made;
};
const word = (made, text) => { made.dataset.say = text; made.textContent = say(text); return made; };
const turn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export function mountArmory({ state, apply, field, late, camera, canvas, draw, pulse, tank, turret, gun, pod, modules, hardpoints, highlight, glow, hidden = [], cover }) {
  const scope = new AbortController(), { signal } = scope;
  const dialog = element('dialog', 'armory');
  dialog.dataset.tongue = ''; dialog.setAttribute('aria-labelledby', 'armory-title');
  dialog.innerHTML = `
    <header><h2 id="armory-title" data-say="무장고"></h2><div class="armory-tabs" hidden>
      <button type="button" data-route data-say="작전 경로" aria-pressed="false"></button><button type="button" data-say="무장고" aria-pressed="true"></button>
    </div><p class="armory-scrap"><span data-say="잔해"></span> <b></b></p><button type="button" data-close data-say-label="닫기">×</button></header>
    <div class="armory-stage" data-say-label="전차 보기"></div>
    <section class="armory-panel" data-say-label="무장 값">
      <h3 data-say="고정 무장"></h3><div class="armory-fixed"></div>
      <h3 data-say="부포 자리"></h3><div class="armory-slots"></div>
      <div class="armory-card"><h3></h3><p class="armory-note"></p><dl></dl><div class="armory-roe" role="group" data-say-label="교전 규칙"></div></div>
      <h3 data-say="보유 부포"></h3><ul class="armory-owned"></ul>
    </section>`;
  const find = selector => dialog.querySelector(selector);
  const stage = find('.armory-stage'), title = find('.armory-card h3');
  let slot = hardpoints[0].id, viewing = null, showing = false, last, stale = 0, done;

  const choose = (button, run) => button.addEventListener('click', run, { signal });
  const fixedRows = fixed.map(id => {
    const button = element('button', '', find('.armory-fixed'));
    word(button, WEAPON_CATALOG[id].name);
    choose(button, () => { slot = null; viewing = id; show(); focus(id === 'main' ? gun : pod, id === 'main' ? 0 : .9); });
    return { id, button };
  });
  const slotRows = hardpoints.map(point => {
    const button = element('button', '', find('.armory-slots'));
    button.dataset.slot = point.id;
    const name = element('span', '', button), weapon = element('b', '', button);
    choose(button, () => selectSlot(point));
    return { point, button, name, weapon };
  });
  const values = fields.map(([label]) => {
    const list = find('.armory-card dl');
    word(element('dt', '', list), label);
    const cell = element('dd', '', list);
    return { value: element('span', '', cell), delta: element('em', '', cell) };
  });
  word(element('dt', '', find('.armory-card dl')), '교전 규칙');
  const roeText = element('dd', '', find('.armory-card dl'));
  const roeButtons = roes.map(([mode, label]) => {
    const button = word(element('button', '', find('.armory-roe')), label);
    button.dataset.roe = mode;
    choose(button, () => { if (state.setRoe(current(), mode)) show(); });
    return { mode, label, button };
  });
  const ownedRows = SECONDARY_IDS.map(id => {
    const row = element('li', '', find('.armory-owned'));
    row.dataset.weapon = id;
    const name = word(element('button', 'armory-name', row), WEAPON_CATALOG[id].name);
    const count = element('span', 'armory-count', row), action = element('button', 'armory-action', row), buy = element('button', 'armory-buy', row);
    choose(name, () => { viewing = id; show(); focusSlot(hardpoints.find(point => point.id === slot)); });
    choose(buy, () => { if (state.buy(id)) show(); });
    choose(action, () => {
      const mounted = slot && state.record.loadout[slot] === id;
      const target = slot ?? hardpoints.find(point => !state.record.loadout[point.id])?.id;
      viewing = null;
      if (mounted ? state.unequip(slot) : target && state.equip(target, id)) {
        if (!mounted) slot = target;
        viewing = null;
        show();
        focusSlot(hardpoints.find(point => point.id === slot));
      } else show();
    });
    return { id, name, count, action, buy };
  });

  /** 갖지 않은 부포를 고르면 고른 자리에 미리 얹는다. 저장하는 장착은 바꾸지 않는다. */
  function mount() {
    const { loadout, owned } = state.record;
    apply(viewing && slot && SECONDARY_IDS.includes(viewing) && !owned[viewing] ? { ...loadout, [slot]: viewing } : loadout);
    collect();
  }
  function show() {
    mount();
    render();
  }

  /** 화면에 값을 보이는 무기. */
  const current = () => viewing ?? (slot ? state.record.loadout[slot] : null);
  function render() {
    const { loadout, roe } = state.record;
    for (const { id, button } of fixedRows) button.setAttribute('aria-pressed', String(current() === id));
    for (const { point, button, name, weapon } of slotRows) {
      button.setAttribute('aria-pressed', String(point.id === slot));
      name.textContent = say(point.label);
      const id = loadout[point.id];
      weapon.textContent = say(WEAPON_CATALOG[id]?.name ?? '빈 자리');
    }
    const { scrap, owned } = state.record;
    find('.armory-scrap b').textContent = scrap;
    const id = current(), weapon = WEAPON_CATALOG[id], base = slot && viewing ? WEAPON_CATALOG[loadout[slot]] : undefined;
    title.textContent = say(weapon?.name ?? '빈 자리');
    find('.armory-note').textContent = weapon?.note ? say(weapon.note) : '';
    fields.forEach(([, read, unit, from, before], i) => {
      const { value, delta } = values[i];
      if (!weapon) { value.textContent = '—'; delta.textContent = ''; return; }
      const low = from ? from(weapon) + '–' : '';
      // 둘레 피해가 없는 무기의 살상반경은 줄표로 적는다.
      value.textContent = unit === 'm' && !read(weapon) ? '—' : (before ? say(before) + ' ' : '') + low + read(weapon) + (unit ? ' ' + say(unit) : '');
      const gap = base && base !== weapon ? +(read(weapon) - read(base)).toFixed(1) : 0;
      delta.textContent = gap ? (gap > 0 ? '+' : '−') + Math.abs(gap) : '';
      delta.className = gap > 0 ? 'up' : gap < 0 ? 'down' : '';
    });
    roeText.textContent = weapon ? say(roes.find(([mode]) => mode === roe[id])[1]) : '—';
    for (const { mode, button } of roeButtons) {
      button.disabled = !weapon;
      button.setAttribute('aria-pressed', String(Boolean(weapon) && roe[id] === mode));
    }
    for (const { id: own, name, count, action, buy } of ownedRows) {
      name.setAttribute('aria-pressed', String(viewing === own));
      const mounted = slot && loadout[slot] === own, price = WEAPON_CATALOG[own].cost;
      count.textContent = '×' + owned[own];
      word(action, mounted ? '해제' : '장착');
      action.disabled = !owned[own] || !slot && !hardpoints.some(point => !loadout[point.id]);
      buy.textContent = say('구매') + ' ' + price;
      buy.hidden = owned[own] >= OWN_LIMIT;
      buy.disabled = scrap < price;
    }
    for (const point of hardpoints) {
      const on = point.id === slot;
      point.ring.visible = showing && on;
      if (on && showing) { point.ring.material = highlight; point.ring.scale.setScalar(1.5); }
    }
  }

  // 시점: 고른 곳을 향해 부드럽게 옮긴다. 끌기와 확대는 목표값을 바꾼다.
  const view = { yaw: 0, pitch: 0, dist: 0 }, want = { yaw: 0, pitch: .42, dist: 30 };
  let anchor = null;
  function focus(part, yaw, dist = 17) {
    anchor = part;
    want.yaw = tank.rotation.y + turret.rotation.y + yaw;
    want.pitch = .5; want.dist = dist;
  }
  function focusSlot(point) {
    if (!point) return;
    const { x, z } = point.pos, base = point.parent === turret ? 0 : -turret.rotation.y;
    focus(point.ring, base + Math.atan2(x, z) + (Math.abs(x) < .5 ? .5 : 0));
  }
  function selectSlot(point) {
    slot = point.id; viewing = null;
    focusSlot(point);
    show();
  }

  // 대기 연출: 관절마다 임의의 각도를 골라 천천히 옮긴다. 각도는 라디안, 속도는 초당 라디안이다.
  const joint = (object, axis, low, high, speed) => ({ object, axis, low, high, speed, home: 0, to: 0, wait: 0 });
  const joints = [joint(turret, 'y', -.9, .9, .24), joint(gun, 'x', -.21, .03, .08)];
  // 부포는 연 동안에도 늘 수 있어 끼울 때마다 새 문의 관절을 더한다.
  const jointed = new WeakSet();
  function collect() {
    for (const { userData: { head } } of modules) {
      if (!head || jointed.has(head)) continue;
      jointed.add(head);
      const added = [joint(head, 'y', -1.4, 1.4, .5), joint(head, 'x', -.26, .08, .2)];
      for (const each of added) each.home = head.rotation[each.axis];
      joints.push(...added);
    }
  }
  function drift(dt) {
    for (const each of joints) {
      each.wait -= dt;
      if (each.wait <= 0) { each.to = each.low + Math.random() * (each.high - each.low); each.wait = 2.5 + Math.random() * 3.5; }
      const gap = each.to - each.object.rotation[each.axis], step = each.speed * dt;
      each.object.rotation[each.axis] += Math.max(-step, Math.min(step, gap * Math.min(1, dt * 3)));
    }
  }

  // 열기 전 값.
  const saved = { yaw: 0, pitch: 0, dist: 0, emissive: 0, opacity: 0, light: 0 };
  const rings = hardpoints.map(point => ({ point, visible: false, material: null, size: 1 })), shown = hidden.map(object => ({ object, visible: true }));
  function keep() {
    savedPosition.copy(camera.position); savedTurn.copy(camera.quaternion); savedTarget.copy(late.camTarget);
    saved.yaw = late.camYaw; saved.pitch = late.camPitch; saved.dist = late.camDist;
    saved.emissive = glow.lens.emissiveIntensity; saved.opacity = glow.halo.material.opacity; saved.light = glow.light.intensity;
    for (const each of joints) each.home = each.object.rotation[each.axis];
    for (const each of rings) { each.visible = each.point.ring.visible; each.material = each.point.ring.material; each.size = each.point.ring.scale.x; }
    for (const each of shown) { each.visible = each.object.visible; each.object.visible = false; }
  }
  function restore() {
    for (const each of joints) each.object.rotation[each.axis] = each.home;
    for (const each of rings) { each.point.ring.visible = each.visible; each.point.ring.material = each.material; each.point.ring.scale.setScalar(each.size); }
    for (const each of shown) each.object.visible = each.visible;
    glow.lens.emissiveIntensity = saved.emissive; glow.halo.material.opacity = saved.opacity; glow.light.intensity = saved.light;
    late.camYaw = saved.yaw; late.camPitch = saved.pitch; late.camDist = saved.dist; late.camTarget.copy(savedTarget);
    camera.position.copy(savedPosition); camera.quaternion.copy(savedTurn);
    camera.clearViewOffset();
    camera.updateMatrixWorld();
  }

  /** 전차가 왼쪽(또는 위) 화면의 가운데에 오도록 투영의 중심을 옮긴다. */
  function centre() {
    if (!showing) return;
    const whole = boxOf(canvas), part = boxOf(stage);
    if (!whole.width || !part.width) return;
    camera.setViewOffset(whole.width, whole.height, whole.width / 2 - (part.left - whole.left + part.width / 2), whole.height / 2 - (part.top - whole.top + part.height / 2), whole.width, whole.height);
    stale = 2;
  }
  const observer = new ResizeObserver(centre);
  observer.observe(stage); observer.observe(canvas);

  const pointers = new Map();
  let spread = 0;
  const clamp = () => { want.pitch = Math.max(.08, Math.min(1.3, want.pitch)); want.dist = Math.max(9, Math.min(70, want.dist)); };
  const apart = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  stage.addEventListener('pointerdown', event => {
    if (pointers.size >= 2) return;
    stage.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) spread = apart();
  }, { signal });
  stage.addEventListener('pointermove', event => {
    const at = pointers.get(event.pointerId);
    if (!at) return;
    const dx = event.clientX - at.x, dy = event.clientY - at.y;
    at.x = event.clientX; at.y = event.clientY;
    if (pointers.size === 2) { const next = apart(); want.dist *= spread / next; spread = next; }
    else { want.yaw -= dx * .0065; want.pitch += dy * .0055; }
    clamp();
  }, { signal });
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(kind, event => pointers.delete(event.pointerId), { signal });
  stage.addEventListener('wheel', event => { event.preventDefault(); want.dist *= Math.exp(event.deltaY * .0012); clamp(); }, { passive: false, signal });

  function frame(now) {
    if (!showing) return;
    const dt = last === undefined ? 0 : Math.min(.05, Math.max(0, (now - last) / 1000));
    last = now;
    pulse(now);
    drift(dt);
    tank.updateMatrixWorld();
    if (anchor) anchor.getWorldPosition(goal); else goal.copy(tank.position).y += lift;
    const ease = dt ? 1 - Math.exp(-dt * 5) : 1;
    look.lerp(goal, ease);
    view.yaw += turn(want.yaw - view.yaw) * ease;
    view.pitch += (want.pitch - view.pitch) * ease;
    view.dist += (want.dist - view.dist) * ease;
    late.camTarget.copy(look);
    late.camYaw = view.yaw; late.camPitch = view.pitch; late.camDist = view.dist;
    field.placeCamera(camera, 0, 0);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    draw();
  }

  function close() {
    if (!showing) return;
    showing = false;
    pointers.clear();
    viewing = null;
    apply(state.record.loadout);
    restore();
    document.body.removeAttribute('data-armory');
    canvas.classList.remove('armory-canvas');
    stale = 2;
    draw();
    state.flush();
    done?.(); done = undefined;
  }
  dialog.addEventListener('close', close, { signal });
  choose(find('[data-close]'), () => dialog.close());
  choose(find('[data-route]'), () => dialog.close());
  addEventListener('lq:language', () => { relabel(dialog); if (showing) render(); }, { signal });
  document.body.append(dialog);
  relabel(dialog);

  return {
    get showing() { return showing; },
    /** 무장고를 연 동안과 닫은 직후의 그림을 다시 그려야 하는지. */
    redraw() { return showing || stale > 0 && stale-- > 0; },
    frame,
    /** 닫힐 때 끝난다. */
    open({ tabs = false } = {}) {
      if (showing) return Promise.resolve();
      showing = true;
      state.refresh();
      last = undefined;
      collect();
      keep();
      cover?.();
      find('.armory-tabs').hidden = !tabs;
      find('h2').hidden = tabs;
      anchor = null; viewing = null; slot = hardpoints[0].id;
      // 앞 왼쪽 위에서 전차 전체를 본다.
      look.copy(tank.position).y += lift;
      view.yaw = want.yaw = tank.rotation.y - .7;
      view.pitch = want.pitch = .42;
      view.dist = want.dist = 34;
      for (const each of joints) each.wait = 0;
      document.body.setAttribute('data-armory', '');
      canvas.classList.add('armory-canvas');
      relabel(dialog);
      dialog.showModal();
      show();
      centre();
      state.flush();
      frame(performance.now());
      return new Promise(resolve => { done = resolve; });
    },
    shut() { dialog.close(); close(); },
    dispose() {
      if (showing) { dialog.close(); close(); }
      scope.abort();
      observer.disconnect();
      dialog.remove();
    },
  };
}
