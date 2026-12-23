// 소리표. 배경음악은 없다. 시각은 장면 안에서 센 초이고, 발사·폭발·붕괴는 촬영 기록의 장 번호를 그대로 쓴다. 파일은 모두 game-mode/public/audio 에 있다.
/** 촬영 기록의 사건마다 붙는 소리. every 는 같은 소리 사이의 가장 짧은 간격(초)이다. long 은 끝까지 울리는 길이(초)로, 적지 않으면 2.2초다. 번호가 없는 파일은 넷 가운데 하나씩 돌려 쓴다. */
export const onEvent = {
  fire: { file: 'CannonBlast', gain: .95, long: 2.8 },
  missile: { file: 'MissileLaunch', gain: .5, every: .16 },
  'shot:missile': { file: 'MissileLaunch', gain: .3, every: .25 },
  'shot:grenade': { file: 'AGLShot', gain: .35, every: .12 },
  'enemyfire:enemyShell': { file: 'EnemyCannon', gain: .45, every: .15 },
  'shot:enemyRocket': { file: 'MissileLaunch', gain: .22, every: .2 },
  'shot:enemyTracer': { file: 'EnemyMG', gain: .2, every: .35 },
  'gone:main': { file: 'ImpactExplosion_strong', gain: .55, every: .14 },
  'gone:podMissile': { file: 'ImpactExplosion_weak', gain: .45, every: .2 },
  'gone:enemyShell': { file: 'ImpactExplosion_weak', gain: .4, every: .12 },
  blast: { file: 'ImpactExplosion_strong', gain: .8, every: .06 },
  kill: { file: 'ImpactExplosion_strong', gain: .65, every: .12 },
  bomb: { file: 'ImpactExplosion_strong', gain: .9, every: .06 },
  crush: { file: 'VehicleCrush_large', gain: 1.35 },
  fell: { file: 'BuildingCollapse_tall', gain: 1.45, long: 9 },
};
/** 부포의 예광탄이 이어지는 동안 까는 연사음과 끝소리. */
export const tracer = { loop: 'KashtanFire_loop', end: 'KashtanFire_end', gain: .34, hold: .16 };
/** 멀리서 내려다보는 장면은 소리를 줄이고 높은 소리를 깎는다: [크기, 거르개(Hz)]. */
export const far = { '01': [.5, 2600], '04': [.17, 6500], '07': [.19, 6500], '10': [.28, 6500], '14': [.18, 7000], '17': [.23, 8000] };

/** 장면마다 까는 소리. 제트기는 높낮이가 미끄러지는 음이 없는 JetAway 만 쓴다. at·to 는 초, loop 는 되풀이, ring 은 장면이 바뀌어도 끝까지 울리는 소리, chop 은 소리 조각을 날개 주기로 끊은 것, low 는 낮은 소리만 남기는 거르개(Hz). */
const drive = (file, gain, more) => ({ file, loop: true, gain, ...more }), rotor = (gain, more) => ({ file: 'ImpactExplosion_strong_v3', chop: 17, from: .5, gain, ...more });
export const beds = {
  '01': [drive('Drive_slow_v1', .85, { low: 500, in: 1.2 }), { file: 'JetAway_v2', gain: .3, low: 700, in: .6 }],
  '02': [drive('Drive_fast_v1', 1.05)],
  '03': [drive('Drive_slow_v2', .7), drive('Drive_fast_v3', .45, { low: 900 })],
  '04': [drive('Drive_slow_v1', .35, { low: 900 }), { file: 'RadioSquelch_open_v1', at: 1.56, gain: .5 }, { file: 'RadioSquelch_close_v1', at: 4.16, gain: .4 }],
  '05': [drive('Drive_slow_v3', .4)],
  '06': [drive('Drive_fast_v3', .6)],
  '07': [rotor(.9, { to: 3.4 }), drive('Drive_slow_v1', .25, { low: 900 })],
  '08': [rotor(1.5, { to: 2.2 }), drive('Drive_slow_v4', .4)],
  '09': [{ file: 'JetAway_v1', gain: 1.4, in: .15, ring: true }, { file: 'JetAway_v3', at: .5, gain: .9, in: .3, ring: true }],
  '10': [drive('Drive_fast_v1', .3, { low: 900 }), { file: 'JetAway_v2', at: .3, gain: .8, in: .4, ring: true }],
  '11': [drive('Drive_fast_v2', 1.05, { in: .1 })],
  '12': [{ file: 'WaterWade_v3', loop: true, gain: .9, in: .3 }],
  '13': [{ file: 'WaterWade_v2', loop: true, gain: .95 }, drive('Drive_slow_v2', .3)],
  '14': [drive('Drive_slow_v4', .35, { low: 900 })],
  '15': [drive('Drive_pivot_v1', .5)],
  '16': [drive('Drive_slow_v3', .3, { in: .3 }), { file: 'Drive_pivot_v2', loop: true, gain: .4, to: 1.5, out: .3 },
    // 포탑이 두리번거릴 때마다 도는 소리. 시각은 shots.js 의 search 와 같다.
    ...[[3.8, 4.5], [4.9, 7.1], [7.45, 8.3], [8.8, 10.6], [10.95, 11.65]].map(([at, to]) => ({ file: 'Drive_pivot_v2', loop: true, gain: .32, at, to: to + .1, in: .25, out: .3 }))],
  '17': [drive('Drive_slow_v4', .35, { low: 900 })],
};
/** 검은 화면에서 멀어지는 여운. at 은 마지막 장면이 끝난 뒤의 초. */
export const tail = [{ at: 0, file: 'BuildingCollapse_tall_v3', gain: 1.2, low: 320, out: 2.8 }, { at: 0, file: 'ImpactExplosion_strong_v2', gain: 1.1, low: 240, out: 2.8 }];
