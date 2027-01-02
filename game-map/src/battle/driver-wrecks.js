// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 길에서 사라진 차와 남은 차체. 눌린 차는 길을 막고, 터진 차체는 연기를 내다가 전차가 밟으면 납작해진다.
import { field } from '../../../game-mode/src/field/hook.js';
import { hooks } from './hooks.js';

const { hypot } = Math;

export function driverWrecks() {
  const gone = hooks.lostCars, wrecks = [], smoking = [];
  /** 이 차는 다시 나오지 않는다. 조각을 떠났다 돌아와도 같다. */
  function lose(c) { c.gone = true; if (!gone.has(c.tile.id)) gone.set(c.tile.id, new Set()); gone.get(c.tile.id).add(c.index); }
  /** 남은 차체를 적는다. 차체의 수는 정해져 있어 오래된 것부터 다시 쓴다. 그 자리의 옛 기록은 뺀다. */
  function leave(wreck) {
    const at = wrecks.findIndex(({ mesh }) => mesh === wreck.mesh);
    if (at >= 0) wrecks.splice(at, 1);
    wrecks.push(wreck);
  }
  /** 터지고 불탄 차체가 남는다. */
  function burst(c, hit) {
    lose(c);
    const mesh = field.flattenCar(c, { burnt: true, hit });
    leave({ x: c.x, z: c.z, mesh, burnt: true, car: { x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, kind: c.kind } });
    smoking.push({ x: c.x, y: c.y, z: c.z, until: field.clock + 14, next: 0 });
  }
  function crushed(c, mine) { lose(c); leave({ x: c.x, z: c.z, mesh: field.flattenCar(c, { mine }) }); }
  return {
    lose, burst, crushed, list: wrecks,
    isGone: (tile, index) => gone.get(tile.id)?.has(index),
    /** 전차가 밟은 차체를 누르고 연기를 낸다. */
    step(tx, tz) {
      for (const w of wrecks) if (w.burnt && w.mesh && hypot(w.x - tx, w.z - tz) < 9 && field.under(w.x, w.z, .6, w.car.y)) { w.burnt = false; field.pressWreck(w.mesh, w.car); }
      for (let i = smoking.length - 1; i >= 0; i--) {
        const s = smoking[i];
        if (field.clock > s.until) { smoking.splice(i, 1); continue; }
        if (field.clock > s.next) { s.next = field.clock + .16; field.puff(s.x, s.y + .9, s.z, .3, 1.7, .2, .8, 3.4, 2.2, .5, .06); if (field.clock < s.until - 8) field.puff(s.x, s.y + .8, s.z, 0, 1.6, 0, 1.1, .3, .5, .8, 1, true); }
      }
    },
    reset() { gone.clear(); wrecks.length = smoking.length = 0; },
  };
}
