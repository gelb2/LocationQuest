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
  tomahawk: { shots: ['tomahawk'], sounds: ['CruiseLaunch', 'CruiseImpact'] },
  // LOCAAS 모체는 맞지 않고 갈라지므로 맞는 탄은 자탄이다.
  locaas: { shots: ['locaasDart'], sounds: ['CruiseLaunch', 'LocaasSplit'] },
  harop: { shots: ['harop'], sounds: ['HaropLaunch'] },
};
export const weaponIds = Object.keys(WEAPON_CATALOG);
export const steps = { buy: '구매', mount: '장착', fire: '발사', shot: '탄', hit: '명중', damage: '피해', sound: '소리', reload: '재장전' };

const all = (names, counts) => names.length > 0 && names.every(name => counts[name] > 0);
/** `seen` 은 창구가 센 수다. 살 수 없는 고정 무장은 구매 칸이 비어 있다. */
export function weaponSteps(id, seen, heard = true) {
  const { shots = [], sounds = [] } = signs[id] ?? {};
  return {
    buy: seen.bought,
    mount: seen.mounted === true,
    fire: seen.fired > 0,
    shot: all(shots, seen.shots),
    hit: shots.length > 0 && shots.every(kind => (seen.direct[kind] ?? 0) + (seen.splash[kind] ?? 0) > 0),
    damage: shots.length > 0 && shots.some(kind => seen.damage[kind] > 0),
    // 브라우저가 소리를 아직 허락하지 않았으면 재지 않은 것이다. 실패도 통과도 아니다.
    sound: heard ? all(sounds, seen.sounds) : null,
    reload: seen.reloads > 0,
  };
}
/** 값이 없는 단계(undefined)는 그 무기에 없는 단계, null 은 재지 못한 단계다. */
export const verdict = found => Object.values(found).every(value => value !== false) ? '통과' : '실패';

/** 프레임 간격(ms)의 앞 `count` 개. */
export function frameStats(gaps, count = gaps.length, works) {
  if (!count) return { frames: 0, median: null, p95: null, longest: null, over33: 0, mean: null, workMean: null, work: null, work95: null };
  const order = list => Float64Array.from(list.subarray ? list.subarray(0, count) : list.slice(0, count)).sort();
  const sorted = order(gaps), busy = works && order(works);
  const at = (share, list = sorted) => +list[Math.max(0, Math.ceil(count * share) - 1)].toFixed(1);
  const middle = list => { let sum = 0; for (let i = 0; i < count; i++) sum += list[i]; return +(sum / count).toFixed(2); };
  let over33 = 0;
  for (const gap of sorted) if (gap > 33) over33++;
  return { frames: count, median: at(.5), p95: at(.95), longest: at(1), over33, mean: middle(gaps), workMean: works ? middle(works) : null, work: busy ? at(.5, busy) : null, work95: busy ? at(.95, busy) : null };
}

/** 바로 앞과 바로 뒤의 빈 거리보다 더 든 시간(ms). 기기가 뜨거워져도 앞뒤 무기를 견줄 수 있다. */
export function above(frame, ...rests) {
  const known = rests.filter(rest => rest?.frames), over = key => known.length && frame.frames ? +(frame[key] - known.reduce((sum, rest) => sum + rest[key], 0) / known.length).toFixed(2) : null;
  return { mean: over('mean'), work: over('workMean') };
}
/** 빈 거리보다 프레임 간격이 많이 늘어난 차례. 화면 주기에 묶여 0.5ms 안에서 같으면 더 든 계산 시간으로 가른다. */
export const slowest = rows => rows.filter(row => row.extra && row.extra.mean !== null).sort((a, b) =>
  Math.round(b.extra.mean * 2) - Math.round(a.extra.mean * 2) || b.extra.work - a.extra.work);

/** 프레임 번호 구간 [from, to) 들의 평균. `lists` 는 { 이름: 값의 배열 }. */
export function spanMeans(spans, lists) {
  const found = { frames: spans.reduce((sum, [from, to]) => sum + to - from, 0) };
  for (const [name, list] of Object.entries(lists)) {
    let sum = 0;
    for (const [from, to] of spans) for (let i = from; i < to; i++) sum += list[i];
    found[name] = found.frames ? +(sum / found.frames).toFixed(2) : null;
  }
  return found;
}
/** 켠 구간과 끈 구간의 차이. 되풀이마다의 차이도 남겨 같은 결과가 거듭 나왔는지 본다. */
export function shareOf(on, off, lists) {
  const lit = spanMeans(on, lists), dark = spanMeans(off, lists), names = Object.keys(lists);
  const minus = (a, b) => Object.fromEntries(names.map(name => [name, a[name] === null || b[name] === null ? null : +(a[name] - b[name]).toFixed(2)]));
  return { on: lit, off: dark, saved: minus(lit, dark), rounds: on.map((span, i) => minus(spanMeans([span], lists), spanMeans([off[i]], lists))) };
}

/** 하나라도 실패하거나 돌리지 못하면 전체 통과가 아니다. 만들지 않은 기능은 따로 센다. */
export function summary(rows, expected) {
  const count = { 통과: 0, 실패: 0, 미검사: 0, 미구현: 0 };
  for (const row of rows) count[row.verdict]++;
  const missing = expected.filter(id => !rows.some(row => row.id === id));
  count.미검사 += missing.length;
  const unheard = rows.filter(row => Object.values(row.steps ?? {}).includes(null)).length;
  return { count, missing, unheard, passed: unheard === 0 && count.실패 === 0 && count.미검사 === 0 && count.통과 > 0 };
}
