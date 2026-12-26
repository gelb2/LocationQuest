// 정본: [명령 메뉴](../../../../design/BATTLE-CANON.md#명령-메뉴)
// 포탑별 교전 규칙의 목록: 주포, 미사일포드, 부포 자리마다 한 줄. 고른 줄은 여기에만 있다.
import { SLOT_LABELS, TURRET_IDS, WEAPON_CATALOG } from '../../../../game-mode/src/weapons/catalog.js';
import { say } from '../../shared/copy/index.js';
import { icon, optionIcon } from '../../shared/icons.js';

/** `tapped` 는 두 번 누른 둘째 누름을 흘려보내는 싸개다. */
export function weaponList({ turretModes, cycleTargetMode, turretWeapon, ROE_META }, tapped, signal) {
  const list = document.createElement('div');
  list.className = 'command-weapons'; list.hidden = true;
  let row = 0;
  const write = (made, text) => { made.dataset.say = text; made.textContent = say(text); };
  const weapons = TURRET_IDS.map((key, index) => {
    const element = document.createElement('button'), label = document.createElement('span'), name = document.createElement('span'), value = document.createElement('b');
    element.type = 'button';
    label.append(name);
    // 같은 부포를 여러 자리에 끼워도 어느 포탑인지 알아보게 자리 이름을 함께 적는다.
    if (SLOT_LABELS[key]) { const slot = document.createElement('small'); write(slot, SLOT_LABELS[key]); label.append(slot); }
    element.innerHTML = icon('all');
    element.append(label, value);
    element.addEventListener('click', tapped(() => { select(index); change(1); }), { signal });
    list.append(element);
    return { key, element, name, value, mark: element.querySelector('use') };
  });
  function showWeapon({ key, value, mark }) {
    const { label, color } = ROE_META[turretModes[key]];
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
    /** 무기를 끼운 포탑만 보이고 첫 줄을 고른다. */
    show() {
      for (const { key, element, name } of weapons) {
        const weapon = turretWeapon(key);
        element.hidden = !weapon;
        if (weapon) write(name, WEAPON_CATALOG[weapon].name);
      }
      select(0);
      weapons.forEach(showWeapon);
    },
    move(direction) {
      if (direction === 'left' || direction === 'right') { change(direction === 'right' ? 1 : -1); return; }
      // 빈 자리의 줄은 건너뛴다.
      let next = row;
      do next = (next + weapons.length + (direction === 'down' ? 1 : -1)) % weapons.length; while (weapons[next].element.hidden);
      select(next);
    },
  };
}
