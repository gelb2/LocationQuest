// 정본: [명령 메뉴](../../../../design/BATTLE-CANON.md#명령-메뉴)
// 무기별 교전 규칙의 목록. 고른 줄은 여기에만 있다.
import { WEAPON_CATALOG } from '../../../../game-mode/src/weapons/catalog.js';
import { say } from '../../shared/copy/index.js';
import { icon, optionIcon } from '../../shared/icons.js';

const weaponNames = Object.fromEntries(Object.values(WEAPON_CATALOG).map(w => [w.id, w.name]));

/** `tapped` 는 두 번 누른 둘째 누름을 흘려보내는 싸개다. */
export function weaponList({ weaponTargetModes, cycleTargetMode, countedWeapons, ROE_META }, tapped, signal) {
  const list = document.createElement('div');
  list.className = 'command-weapons'; list.hidden = true;
  let row = 0;
  const weapons = Object.entries(weaponNames).map(([key, name], index) => {
    const element = document.createElement('button'), label = document.createElement('span'), value = document.createElement('b');
    element.type = 'button';
    label.dataset.say = name; label.textContent = say(name);
    element.innerHTML = icon('all');
    element.append(label, value);
    element.addEventListener('click', tapped(() => { select(index); change(1); }), { signal });
    list.append(element);
    return { key, element, value, mark: element.querySelector('use') };
  });
  function showWeapon({ key, value, mark }) {
    const { label, color } = ROE_META[weaponTargetModes[key]];
    value.textContent = say(label);
    value.style.color = color;
    mark.setAttribute('href', optionIcon(label));
  }
  function select(index) {
    weapons[row].element.classList.remove('active');
    row = index;
    weapons[row].element.classList.add('active');
    weapons[row].element.scrollIntoView?.({ block: 'nearest' });
  }
  function change(step) {
    cycleTargetMode(weapons[row].key, step);
    showWeapon(weapons[row]);
  }
  return {
    list,
    /** 끼운 무기만 보이고 첫 줄을 고른다. */
    show() {
      const counted = countedWeapons();
      for (const { key, element } of weapons) element.hidden = !counted.includes(key);
      select(0);
      weapons.forEach(showWeapon);
    },
    move(direction) {
      if (direction === 'left' || direction === 'right') { change(direction === 'right' ? 1 : -1); return; }
      // 끼우지 않은 부포의 줄은 건너뛴다.
      let next = row;
      do next = (next + weapons.length + (direction === 'down' ? 1 : -1)) % weapons.length; while (weapons[next].element.hidden);
      select(next);
    },
  };
}
