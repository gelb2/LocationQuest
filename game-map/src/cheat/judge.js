// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 관측한 값에서 판정만 한다. 게임을 부르지 않는다.
import { WEAPON_CATALOG } from '../../../game-mode/src/weapons/catalog.js';

/** 무기마다 나가야 하는 탄과 나야 하는 소리. 무기를 더하면 여기에도 적는다(cheat-judge.test.js 가 대조한다). */
export const signs = {
  main: { shots: ['main'], sounds: ['CannonBlast'] },
  pod: { shots: ['podMissile'], sounds: ['MissileLaunch'] },
  hmg: { shots: ['tracer'], sounds: ['HmgShot'] },
  agl: { shots: ['grenade'], sounds: ['AGLShot'] },
  cram: { shots: ['tracer'], sounds: ['CramFire_start', 'CramFire_loop'] },
  kashtan: { shots: ['tracer', 'missile'], sounds: ['KashtanFire_start', 'KashtanFire_loop', 'MissileLaunch'] },
  flamer: { shots: ['flame'], sounds: ['FlameBurst'] },
  losat: { shots: ['losat'], sounds: ['LosatShot'] },
  mlrs: { shots: ['mlrs'], sounds: ['MlrsShot'] },
  autocannon30: { shots: ['autocannon30'], sounds: ['Autocannon30Shot'] },
  mortar120: { shots: ['mortar120'], sounds: ['Mortar120Shot'] },
  flak20: { shots: ['flak20'], sounds: ['Flak20Shot'] },
};
export const weaponIds = Object.keys(WEAPON_CATALOG);
export const steps = { buy: '구매', mount: '장착', fire: '발사', shot: '탄', hit: '명중', damage: '피해', sound: '소리', reload: '재장전' };

const all = (names, counts) => names.length > 0 && names.every(name => counts[name] > 0);
/** `seen` 은 창구가 센 수다. 살 수 없는 고정 무장은 구매 칸이 비어 있다. */
export function weaponSteps(id, seen) {
  const { shots = [], sounds = [] } = signs[id] ?? {};
  return {
    buy: seen.bought,
    mount: seen.mounted === true,
    fire: seen.fired > 0,
    shot: all(shots, seen.shots),
    hit: shots.length > 0 && shots.every(kind => (seen.direct[kind] ?? 0) + (seen.splash[kind] ?? 0) > 0),
    damage: shots.length > 0 && shots.some(kind => seen.damage[kind] > 0),
    sound: all(sounds, seen.sounds),
    reload: seen.reloads > 0,
  };
}
/** 값이 없는 단계(undefined)는 그 무기에 없는 단계다. */
export const verdict = found => Object.values(found).every(value => value !== false) ? '통과' : '실패';

/** 프레임 간격(ms)의 앞 `count` 개. */
export function frameStats(gaps, count = gaps.length, works) {
  if (!count) return { frames: 0, median: null, p95: null, longest: null, over33: 0, work: null, work95: null };
  const order = list => Float64Array.from(list.subarray ? list.subarray(0, count) : list.slice(0, count)).sort();
  const sorted = order(gaps), busy = works && order(works);
  const at = (share, list = sorted) => +list[Math.max(0, Math.ceil(count * share) - 1)].toFixed(1);
  let over33 = 0;
  for (const gap of sorted) if (gap > 33) over33++;
  return { frames: count, median: at(.5), p95: at(.95), longest: at(1), over33, work: busy ? at(.5, busy) : null, work95: busy ? at(.95, busy) : null };
}

/** 95백분위가 긴 차례. 화면 주기에 묶여 1ms 안에서 같으면 한 장을 만드는 데 쓴 시간의 95백분위로 가른다. */
export const slowest = rows => rows.filter(row => row.frame?.frames).sort((a, b) =>
  Math.round(b.frame.p95) - Math.round(a.frame.p95) || b.frame.work95 - a.frame.work95 || b.frame.over33 / b.frame.frames - a.frame.over33 / a.frame.frames);

/** 하나라도 실패하거나 돌리지 못하면 전체 통과가 아니다. 만들지 않은 기능은 따로 센다. */
export function summary(rows, expected) {
  const count = { 통과: 0, 실패: 0, 미검사: 0, 미구현: 0 };
  for (const row of rows) count[row.verdict]++;
  const missing = expected.filter(id => !rows.some(row => row.id === id));
  count.미검사 += missing.length;
  return { count, missing, passed: count.실패 === 0 && count.미검사 === 0 && count.통과 > 0 };
}
