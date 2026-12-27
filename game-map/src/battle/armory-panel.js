// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 무장고의 오른쪽 판: 고정 무장, 부포 자리, 무기 값, 보유 부포. 고른 자리와 보는 무기는 여기서만 바꾼다.
import { OWN_LIMIT, SECONDARY_IDS, WEAPON_CATALOG, roeOf } from '../../../game-mode/src/weapons/catalog.js';
import { say } from '../shared/copy/index.js';

const fixed = ['main', 'pod'];
const roes = [['ground', '지상'], ['air', '공중'], ['both', '양용']];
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

/** `show()` 는 고른 것을 전차와 판에 그리고, `lookFixed(id)` 와 `lookSlot(point)` 는 그 무장으로 시점을 옮긴다. 듣는 것은 `signal` 이 끊기면 멈춘다. */
export function armoryPanel({ state, hardpoints, signal, show, lookFixed, lookSlot }) {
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
  const find = selector => dialog.querySelector(selector), title = find('.armory-card h3');
  let slot = hardpoints[0].id, viewing = null;

  const choose = (button, run) => button.addEventListener('click', run, { signal });
  const lookChosen = () => { const point = hardpoints.find(point => point.id === slot); if (point) lookSlot(point); };
  const fixedRows = fixed.map(id => {
    const button = element('button', '', find('.armory-fixed'));
    word(button, WEAPON_CATALOG[id].name);
    choose(button, () => { slot = null; viewing = id; show(); lookFixed(id); });
    return { id, button };
  });
  const slotRows = hardpoints.map(point => {
    const button = element('button', '', find('.armory-slots'));
    button.dataset.slot = point.id;
    const name = element('span', '', button), weapon = element('b', '', button);
    choose(button, () => { slot = point.id; viewing = null; lookSlot(point); show(); });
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
    choose(button, () => { if (state.setRoe(turret(), mode)) show(); });
    return { mode, label, button };
  });
  const ownedRows = SECONDARY_IDS.map(id => {
    const row = element('li', '', find('.armory-owned'));
    row.dataset.weapon = id;
    const name = word(element('button', 'armory-name', row), WEAPON_CATALOG[id].name);
    const count = element('span', 'armory-count', row), action = element('button', 'armory-action', row), buy = element('button', 'armory-buy', row);
    choose(name, () => { viewing = id; show(); lookChosen(); });
    choose(buy, () => { if (state.buy(id)) show(); });
    choose(action, () => {
      const mounted = slot && state.record.loadout[slot] === id;
      const target = slot ?? hardpoints.find(point => !state.record.loadout[point.id])?.id;
      viewing = null;
      if (mounted ? state.unequip(slot) : target && state.equip(target, id)) {
        if (!mounted) slot = target;
        viewing = null;
        show();
        lookChosen();
      } else show();
    });
    return { id, name, count, action, buy };
  });

  /** 화면에 값을 보이는 무기. */
  const current = () => viewing ?? (slot ? state.record.loadout[slot] : null);
  /** 교전 규칙을 고칠 포탑: 고른 자리, 자리를 고르지 않았으면 고른 고정 무장. */
  const turret = () => slot ?? (fixed.includes(viewing) ? viewing : null);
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
    const rule = weapon && turret() ? roeOf(roe, { [slot]: id }, turret()) : undefined;
    roeText.textContent = rule ? say(roes.find(([mode]) => mode === rule)[1]) : '—';
    for (const { mode, button } of roeButtons) {
      button.disabled = !rule;
      button.setAttribute('aria-pressed', String(rule === mode));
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
  }

  return {
    dialog, find, choose, render,
    /** 고른 부포 자리. 고정 무장을 고르면 비어 있다. */
    get slot() { return slot; },
    /** 전차에 얹을 부포. 갖지 않은 부포를 고르면 고른 자리에 미리 얹는다. 저장하는 장착은 바꾸지 않는다. */
    loadout() {
      const { loadout, owned } = state.record;
      return viewing && slot && SECONDARY_IDS.includes(viewing) && !owned[viewing] ? { ...loadout, [slot]: viewing } : loadout;
    },
    /** 첫 자리를 고른 처음 모습으로 돌린다. */
    reset() { viewing = null; slot = hardpoints[0].id; },
  };
}
