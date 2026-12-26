// 정본: [읽기 창구](../../../WEB-ARCHITECTURE-CANON.md#읽기-창구)
// 전투의 안쪽을 밖에서 읽는 하나뿐인 자리. 값은 베껴서 주고 전투의 물체는 건네지 않는다.
import { audio } from '../../../game-mode/src/audio/index.js';
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { barrels, tankRoot } from '../../../game-mode/src/tank/hull.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG } from '../../../game-mode/src/weapons/catalog.js';
import { strikes } from './breach.js';

const spot = ({ x, y, z }) => [x, y, z];
const sideOf = (enemy, owner) => owner?.escort ? 'escort' : enemy ? 'enemy' : 'tank';

/** 알릴 일의 이름과, 그 일이 일어날 때 게임이 부르는 `field` 의 함수. */
const calls = { shot: 'onShot', hit: 'onHit', damage: 'onDamage', kill: 'onKill', collapse: 'onCollapse', tick: 'watch' };

/** `close()` 를 부르면 `field` 의 함수를 모두 되돌린다. */
export function openProbe() {
  const heard = Object.fromEntries(Object.keys(calls).map(name => [name, []])), wired = new Map();
  // 피해와 격파에는 무기의 이름이 오지 않는다. 바로 앞의 명중에서 읽고, 한 걸음이 끝나면 지운다.
  let blame, aimed = false;
  const from = () => field.blame ?? blame ?? 'flame';
  // 알림 하나에 물체 하나를 돌려 쓴다. 받는 쪽은 부른 동안에만 읽는다.
  const news = { shot: { weapon: '', by: '' }, hit: { weapon: '', by: '', direct: false }, damage: { from: '', share: 0, direct: false }, kill: { from: '', kind: '', crushed: false }, collapse: { deck: false }, tick: { clock: 0 } };
  const fill = {
    shot(note, weapon, enemy, owner) { note.weapon = weapon; note.by = sideOf(enemy, owner); },
    hit(note, shot, { directHitEnemy }) {
      note.weapon = shot.kind; note.by = sideOf(shot.fromEnemy, shot.owner);
      note.direct = aimed = Boolean(directHitEnemy);
      blame = note.by === 'tank' ? shot.kind : undefined;
    },
    // 화염은 명중 없이 바로 피해를 주므로 언제나 직접 맞힌 것이다.
    damage(note, share) { note.from = from(); note.share = share; note.direct = aimed || note.from === 'flame'; aimed = false; },
    kill(note, enemy, crushed) { note.from = from(); note.kind = enemy.isJet ? 'jet' : enemy.kind; note.crushed = Boolean(crushed); },
    collapse(note, building) { note.deck = Boolean(building.isDeck); },
    tick(note) { note.clock = field.clock; blame = undefined; aimed = false; },
  };
  function wire() {
    for (const [name, key] of Object.entries(calls)) {
      const plain = field[key], call = (...args) => {
        const value = plain?.(...args);
        fill[name](news[name], ...args);
        for (const tell of heard[name]) tell(news[name]);
        return value;
      };
      field[key] = call;
      wired.set(key, [plain, call]);
    }
  }
  function close() {
    for (const [key, [plain, call]] of wired) if (field[key] === call) field[key] = plain;
    wired.clear();
    for (const name of Object.keys(calls)) heard[name] = [];
  }

  return {
    /** 고를 수 있는 것의 이름. */
    catalog: () => ({ weapons: Object.keys(WEAPON_CATALOG), secondary: [...SECONDARY_IDS], slots: [...SLOT_IDS], strikes: strikes.map(({ name }) => name), watch: Object.keys(calls) }),
    /** 지금의 전투. 부를 때마다 새로 적으므로 프레임마다 부르지 않는다. */
    state: () => ({
      clock: field.clock, wave: field.waves?.number ?? 0, buildings: field.stats.buildings, tank: spot(tankRoot.position),
      guns: weaponModules.filter(({ userData }) => userData.slot).map(({ userData: { id, slot, fireCd = 0, missileCd = 0, target } }) => ({ id, slot: slot.id, fireCd, missileCd, aimed: Boolean(target) })),
      main: barrels.map(({ recoil }) => recoil), pod: late.podMissileGauge,
      breach: field.breach && { gauge: field.breach.gauge, aiming: strikes[field.breach.aiming]?.name, strikes: strikes.map(({ name, cost }, i) => ({ name, cost, built: field.breach.built(i), left: field.breach.left(i) })) },
      escorts: (field.squad?.units ?? []).map(({ state, live, hp, maxHp }) => ({ state, live, hp, maxHp })),
      enemies: enemies.filter(({ alive }) => alive).map(({ id, kind, isJet, root, hp, maxHp, prey }) => ({ id, kind: isJet ? 'jet' : kind, at: spot(root.position), hp, maxHp, prey: Boolean(prey) })),
      sounds: Object.fromEntries([...audio.polyphony.sounds].filter(([, { played }]) => played).map(([name, { played }]) => [name, played])),
    }),
    /** `name` 이 일어날 때마다 `tell` 을 부른다. 돌려준 함수를 부르면 그만 듣는다. */
    watch(name, tell) {
      if (!Object.hasOwn(calls, name)) throw new Error('없는 알림 ' + name);
      if (!wired.size) wire();
      heard[name].push(tell);
      return () => { heard[name] = heard[name].filter(each => each !== tell); };
    },
    close,
  };
}
