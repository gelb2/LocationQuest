// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { late } from '../../../../game-mode/src/late.js';
import { barrels } from '../../../../game-mode/src/tank/hull.js';
import { weaponModules } from '../../../../game-mode/src/tank/modules.js';
import { OWN_LIMIT, SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG } from '../../../../game-mode/src/weapons/catalog.js';
import { armory } from '../../battle/armory-state.js';

const quiet = Object.fromEntries(SLOT_IDS.map(slot => [slot, null]));

/** 문을 끼우고 사고, 쏘고 재장전하는지 지켜본다. `battle` 은 watching.js 다. */
export function openArms(equip, battle) {
  let watched;
  // 부포 10종의 문은 로딩 때 만들어 둔다. 전투 중에는 만들어 둔 문만 바꿔 끼운다.
  const loadoutOf = ids => Object.fromEntries(SLOT_IDS.map((slot, i) => [slot, ids[i] ?? null]));
  for (let i = 0; i < SECONDARY_IDS.length; i += SLOT_IDS.length) equip(loadoutOf(SECONDARY_IDS.slice(i, i + SLOT_IDS.length)));
  equip();

  const moduleOf = id => weaponModules.find(mod => mod.userData.id === id && mod.userData.slot);
  const mounted = id => WEAPON_CATALOG[id].mountType !== 'hardpoint' || Boolean(moduleOf(id)?.visible);
  /** 무장고의 구매 함수로 한 문을 산다. 값이 정가만큼 줄고 한 문이 늘어야 산 것이다. */
  function buy(id) {
    const { record } = armory;
    if (WEAPON_CATALOG[id].mountType !== 'hardpoint') return undefined;
    const owned = record.owned[id];
    if (owned >= OWN_LIMIT) record.owned[id] = OWN_LIMIT - 1;
    const before = record.scrap, had = record.owned[id];
    const bought = armory.buy(id) === true && armory.record.scrap === before - WEAPON_CATALOG[id].cost && armory.record.owned[id] === had + 1;
    return bought;
  }
  function watchGun(id) {
    if (!id) { watched = undefined; return; }
    if (id === 'main') {
      const last = barrels.map(barrel => barrel.recoil), shots = barrels.map(() => 0);
      watched = () => { for (let i = 0; i < barrels.length; i++) { const { recoil } = barrels[i]; if (recoil > last[i] + 1e-6) { battle.tally.fired++; if (++shots[i] > 1) battle.tally.reloads++; } last[i] = recoil; } };
    } else if (id === 'pod') {
      let last = late.podMissileGauge, spent = false;
      watched = () => { const now = late.podMissileGauge; if (now < last - .5) { battle.tally.fired++; spent = true; } else if (spent && now > last) { battle.tally.reloads++; spent = false; } last = now; };
    } else {
      const { userData } = moduleOf(id);
      let last = userData.fireCd ?? 0;
      // 다음 발은 재장전 시간이 0이 되어야 나간다. 두 번째 발사가 재장전의 증거다.
      watched = () => { const now = userData.fireCd ?? 0; if (now > last + 1e-6) { if (battle.tally.fired++) battle.tally.reloads++; } last = now; };
    }
  }

  /** 끼운 부포를 한꺼번에 지켜본다. 문마다 쏜 횟수를 `battle.tally.guns` 에 적는다. */
  function watchGuns(ids) {
    const guns = ids.map(moduleOf), last = guns.map(gun => gun.userData.fireCd ?? 0);
    battle.tally.guns = Object.fromEntries(ids.map(id => [id, 0]));
    watched = () => { for (let i = 0; i < guns.length; i++) { const now = guns[i].userData.fireCd ?? 0; if (now > last[i] + 1e-6) battle.tally.guns[ids[i]]++; last[i] = now; } };
  }

  return {
    mounted, buy, watchGun, watchGuns,
    /** 지켜보는 문을 전투 한 걸음마다 본다. */
    lookGuns() { if (watched) watched(); },
    /** 한 자리에 한 문만 끼우고 나머지는 내린다. 저장한 장착은 그대로다. */
    only(id, slot) { equip(id && WEAPON_CATALOG[id].mountType === 'hardpoint' ? { ...quiet, [slot]: id } : quiet); },
    mount(ids) { equip(loadoutOf(ids)); },
    /** 무장고와 같은 길로 끼우고 저장한다. */
    choose(slot, id) { if (id) armory.equip(slot, id); else armory.unequip(slot); equip(); },
    restore() { equip(); },
  };
}
