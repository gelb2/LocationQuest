// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { allowReopen } from '../../shared/entry-pass.js';

/** 전투를 시작하는 조건: 자리, 시각, 회차. `until` 은 watching.js 의 기다리기다. */
export function openStart({ battle, navigation, until }) {
  const places = () => (navigation.presets ?? []).map(({ name, at }) => ({ name, at }));
  async function move(name) {
    const place = places().find(each => each.name === name);
    if (!place) throw new Error('없는 위치 ' + name);
    const spot = { at: place.at, yaw: tankRoot.rotation.y };
    battle.position(spot);
    await until(() => field.ready2(...place.at), 40);
    battle.position(spot);
  }
  /** 시계의 바늘을 키보드로 돌리는 것과 같은 길이다(mapped/timeline.js). */
  function clock(hour) {
    const dial = document.querySelector('#timeline .time-dial');
    if (!dial) return false;
    const press = code => dial.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
    press('Home');
    for (let i = 0; i < hour; i++) press('PageUp');
    return true;
  }
  /** 회차는 저장한 기록에서 읽으므로 적고 다시 연다. */
  function round(count) {
    const key = 'lq-battle-argos';
    let run = {};
    try { run = JSON.parse(field.records.getItem(key)) ?? {}; } catch { /* 새 기록으로 적는다 */ }
    field.records.confirm(key, JSON.stringify({ visits: {}, ...run, count }));
    allowReopen();
    location.reload();
  }

  return { places, move, clock, round };
}
