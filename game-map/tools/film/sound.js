// 소리표. 시각은 장면 안에서 센 초이고, 발사·폭발·붕괴는 촬영 기록의 장 번호를 그대로 쓴다. 파일은 모두 game-mode/public/audio 에 있다.
/** 음악 LoFiBGM(150 BPM, 한 마디 1.6초)을 마디에서 잘라 붙인다: 영상 시각, 곡의 시작 마디, 마디 수. */
export const music = [{ at: 0, bar: 28, bars: 4 }, { at: 6.4, bar: 32, bars: 12 }, { at: 25.6, bar: 84, bars: 8 }, { at: 38.4, bar: 92, bars: 2.5 }];
export const musicGain = .85;

/** 촬영 기록의 사건마다 붙는 소리. 포탄과 폭발은 그 소리 자체를 키워 음악 위로 낸다. */
export const onEvent = {
  fire: { file: 'CannonBlast', gain: 1.5 },
  blast: { file: 'ImpactExplosion_strong', gain: 1.15 },
  kill: { file: 'ImpactExplosion_strong', gain: 1.1 },
  crush: { file: 'VehicleCrush_large', gain: 1.6 },
  enemyfire: { file: 'EnemyCannon', gain: 1.3 },
  fell: { file: 'BuildingCollapse_tall', gain: 1.35 },
};

/** 장면마다 까는 소리. 제트기는 높낮이가 미끄러지는 음이 없는 JetAway 만 쓴다. at·to 는 초, loop 는 되풀이, ring 은 장면이 바뀌어도 끝까지 울리는 소리, chop 은 소리 조각을 날개 주기로 끊은 것. */
export const beds = {
  '01': [{ file: 'Drive_slow_v1', loop: true, gain: .5 }],
  '02': [{ file: 'JetAway_v2', gain: .34, in: .3 }, { file: 'Drive_slow_v2', loop: true, gain: .5, at: 1.9, in: .8 }],
  '03': [{ file: 'Drive_fast_v1', loop: true, gain: 1.05 }],
  '04': [{ file: 'Drive_fast_v2', loop: true, gain: .42, in: .2 }],
  '05': [{ file: 'Drive_slow_v3', loop: true, gain: .3 }],
  '06': [{ file: 'RadioSquelch_open_v1', at: .16, gain: .6, ring: true }, { file: 'Drive_fast_v3', loop: true, gain: .6 }, { file: 'RadioSquelch_close_v1', at: 1.92, gain: .5, ring: true }],
  '07': [{ file: 'Drive_fast_v4', loop: true, gain: .85 }, { file: 'RadioSquelch_open_v2', at: .36, gain: .6, ring: true }],
  '08': [{ file: 'Drive_pivot_v1', loop: true, gain: .8 }],
  '09': [{ file: 'ImpactExplosion_strong_v3', chop: 17, from: .5, gain: 1.6 }, { file: 'ShellWhoosh_v2', chop: 17, from: .1, gain: .5 }],
  '10': [{ file: 'ImpactExplosion_strong_v3', chop: 17, from: .5, gain: .8, to: .95 }, { file: 'KashtanFire_loop', loop: true, gain: .75, to: 1.05 }, { file: 'KashtanFire_end_v1', at: 1.05, gain: .75, ring: true }],
  '11': [{ file: 'JetAway_v1', at: .1, gain: 1.5, in: .5, ring: true }, { file: 'Drive_fast_v1', loop: true, gain: .4 }],
  '12': [{ file: 'Drive_slow_v1', loop: true, gain: .3 }],
  '13': [{ file: 'Drive_fast_v2', loop: true, gain: 1.05, in: .1 }],
  '14': [{ file: 'WaterWade_v1', loop: true, gain: .5, in: .15 }],
  '15': [{ file: 'WaterWade_v2', loop: true, gain: .95 }, { file: 'Drive_slow_v2', loop: true, gain: .3 }],
  '16': [{ file: 'WaterWade_v3', loop: true, gain: .3 }],
  '17': [{ file: 'Drive_slow_v3', loop: true, gain: .22, in: .3, out: 1.2 }],
  '18': [{ file: 'Drive_pivot_v2', loop: true, gain: .75, to: 1.35 }],
  '19': [{ file: 'Drive_slow_v4', loop: true, gain: .3 }],
};
/** 검은 화면에서 멀어지는 붕괴 여운. 영상 시각(초)과 낮은 소리만 남기는 거르개(Hz). */
export const tail = [{ at: 42.4, file: 'BuildingCollapse_tall_v3', gain: 1.5, low: 320, out: 2.4 }, { at: 42.4, file: 'ImpactExplosion_strong_v2', gain: 1.4, low: 240, out: 2.5 }];
