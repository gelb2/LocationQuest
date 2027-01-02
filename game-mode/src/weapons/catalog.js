// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 무기 수치의 한 곳. 전투(발사·탄속·피해·화력관제)와 무장고 화면이 같은 값을 읽는다. 다른 모듈을 부르지 않는다.

/** 탄 종류마다의 피해. `splash` 가 0이면 둘레 피해가 없다. 카쉬탄·C-RAM·중기관총의 탄은 같은 `tracer` 다. */
export const HITS = {
  main: { damage: 95, jetDamage: 95, splash: 65, splashRadiusM: 8.5, buildingDamage: 155, splashBuildingDamage: 95 },
  podMissile: { damage: 68, jetDamage: 80, splash: 42, splashRadiusM: 6.5, buildingDamage: 95 },
  missile: { damage: 18, jetDamage: 42, splash: 6, splashRadiusM: 5.0, buildingDamage: 20 },
  grenade: { damage: 6, jetDamage: 6, splash: 4, splashRadiusM: 4.2, buildingDamage: 12 },
  tracer: { damage: 1.5, jetDamage: 4.5, splash: 0, splashRadiusM: 0, buildingDamage: 2 },
  losat: { damage: 260, jetDamage: 260, splash: 30, splashRadiusM: 2.5, buildingDamage: 180 },
  mlrs: { damage: 14, jetDamage: 14, splash: 9, splashRadiusM: 11, buildingDamage: 8, splashBuildingDamage: 8 },
  autocannon30: { damage: 6, jetDamage: 9, splash: 2, splashRadiusM: 2.6, buildingDamage: 9 },
  mortar120: { damage: 60, jetDamage: 60, splash: 45, splashRadiusM: 13, buildingDamage: 90, splashBuildingDamage: 55 },
  flak20: { damage: 1.8, jetDamage: 5, splash: 1.2, splashRadiusM: 6, buildingDamage: 1 },
  // 순항미사일(design/BATTLE-CANON.md 「순항미사일」). `falloffM` 이 있으면 둘레 피해가 거리에 따라 줄고, 건물은 `buildingFalloffM` 이다.
  tomahawk: { damage: 250, jetDamage: 250, splash: 85, splashRadiusM: 15, falloffM: 16, buildingDamage: 320, splashBuildingDamage: 220, buildingFalloffM: 18 },
  locaasDart: { damage: 83, jetDamage: 83, splash: 28, splashRadiusM: 6, buildingDamage: 105 },
  harop: { damage: 125, jetDamage: 125, splash: 42, splashRadiusM: 8, falloffM: 9, buildingDamage: 160 },
};

/** 순항탄의 비행 단계. */
export const CRUISE_PHASE = { climb: 0, cruise: 1, loiter: 2, dive: 3, split: 4 };
/**
 * 순항미사일의 비행. 모든 종류가 같은 엔진(effects/cruise-flight.js)을 쓰고 이 표만 다르다.
 * `maxAloftS` 를 넘기면 떨어뜨리고, `wingS` 뒤에 날개를 편다. `lifeS` 는 풀 크기를 정하는 가장 긴 수명이다.
 * `apexM` 은 지표면 위 정점 높이, `turnM` 은 선회 반지름, `dive` 는 급강하의 처음과 끝 속도다.
 */
export const CRUISE = {
  maxAloftS: 20, wingS: .35, lifeS: 26,
  tomahawk: { apexM: 145, climb: 100, cruise: 95, dive: [95, 130], turnM: 40, shots: 1, gapS: 0 },
  locaas: { apexM: 125, climb: 100, cruise: 90, dive: [90, 90], turnM: 40, shots: 1, gapS: 0, darts: 5 },
  // 자탄은 모체가 갈라진 높이가 정점이다.
  locaasDart: { apexM: 0, climb: 80, cruise: 80, dive: [95, 130], turnM: 30, shots: 0, gapS: 0 },
  harop: { apexM: 70, climb: 60, cruise: 38, dive: [60, 110], turnM: 26, shots: 3, gapS: .45 },
};

/** 날아온 탄 하나가 건물과 광고판에 주는 피해. 주포는 쏜 전차의 값이 따로 있으면(호위전차) 그 값이다. */
export const buildingDamageOf = shot => shot.kind === 'enemyShell' ? 58 : shot.kind === 'enemyRocket' ? HITS.missile.buildingDamage : (shot.kind === 'main' && shot.owner?.hits || HITS[shot.kind] || HITS.tracer).buildingDamage;
/**
 * 곡사탄의 비행: 중력(m/s²)과 거리에 따른 비행 시간(초). 공중폭발탄은 `burstM` 높이에서 터진다.
 * 살보는 `rippleS` 간격으로 `shots` 발을 쏘고, 마지막 발에서 `restS` 뒤에 다음 살보의 첫 발을 쏜다(2026-12-27 사용자 지시: 0.25초).
 */
export const LOB = {
  mortar120: { gravity: 18, baseS: 2.3, perMetreS: 1 / 110, burstM: 0 },
  mlrs: { gravity: 18, baseS: 1.7, perMetreS: 1 / 130, burstM: 6.5, rippleS: .12, shots: 6, restS: .25, spreadM: 7 },
};
/** 화염 줄기 하나와 바닥에 남는 불(0.25초마다)의 피해. */
export const FLAME = { light: 3.2, heavy: 1.8, air: 2.0, building: 4.5, ground: { light: 2.4, other: 1.1, reachM: 2.2 } };
/** 불줄기의 비행: 총구 거리(m), 60분의 1초마다 남는 속도, 중력(m/s²), 유효 사거리 끝에 닿는 시간(초). */
export const FLAME_FLIGHT = { nozzleM: 2.15, drag: .975, gravity: 13.5, reachS: .6 };
/** 총구를 떠난 불줄기가 `reachS` 안에 유효 사거리에 닿는 속도(m/s). */
function flameSpeed(rangeM) {
  const { nozzleM, drag, reachS } = FLAME_FLIGHT, decay = -60 * Math.log(drag);
  return Math.ceil((rangeM - nozzleM) * decay / (1 - Math.exp(-decay * reachS)));
}

/** 주포 일제사격: 세 문이 `gapS` 간격으로 쏘고 반동이 1초에 `recoilPerSecond` 만큼 돌아와야 다시 쏜다. 포신은 `recoilM` 만큼 물러난다. */
export const MAIN_SALVO = { shots: 3, gapS: .22, recoilPerSecond: 2.1, recoilM: 1.45 };
/**
 * 미사일 포드: 네 발(N)을 채우고 1초에 `rechargePerSecond`(r) 발씩 다시 찬다.
 * 스스로 쏠 때는 가득 찬 뒤 `burstGapS`(τ) 간격으로 다 쓸 때까지 쏘고, 다시 가득 찰 때까지 쏘지 않는다.
 * k번째 발 뒤의 게이지는 N − k + r·τ·(k − 1)이다. N·r·τ < 1이면 네 발로 다 쓴다.
 * 첫 발부터 다시 가득 찰 때까지는 N ÷ r = 11.1초로, τ와 관계없다. 연사가 충전을 늦추지 않는다.
 */
export const POD = { gauge: 4, rechargePerSecond: .36, burstGapS: .5, jetRangeM: 225 };
/** 카쉬탄의 유도탄: 지상·헬기와 전투기에 쏘는 간격(초). */
export const KASHTAN_MISSILE = { speed: 86, intervalS: 2.4, jetIntervalS: 1.15 };

// 연사 무기의 분당 발수와 초당 피해는 있는 값에서 계산한다.
const rates = (damage, fireIntervalS, shots = 1) => ({ rpm: Math.round(60 * shots / fireIntervalS), dps: +(damage * shots / fireIntervalS).toFixed(1) });
const entry = item => ({ mountType: 'hardpoint', defaultOwned: 1, cost: 0, defaultRoe: 'both', indirect: false, ...item });
// 신규 5종은 1기째부터 잔해로 산다.
const locked = item => entry({ defaultOwned: 0, ...item });
const mainCycle = +((MAIN_SALVO.shots - 1) * MAIN_SALVO.gapS + 1 / MAIN_SALVO.recoilPerSecond).toFixed(3);
const podInterval = +(1 / POD.rechargePerSecond).toFixed(3);

const rocketCycle = +((LOB.mlrs.shots - 1) * LOB.mlrs.rippleS + LOB.mlrs.restS).toFixed(3);

const kashtanReach = 205;
// 대공포의 최대 사거리는 카쉬탄보다 15% 길다(2026-12-26 사용자 지시).
const flakReach = Math.round(kashtanReach * 1.15);
const tomahawkReach = 280;
// 6연장 로켓은 부포 가운데 가장 멀리 쏜다(2026-12-27 사용자 지시). 토마호크(280m)보다 6m 길게 잡은 값은 세션 판단이다.
const rocketReach = tomahawkReach + 6;
export const WEAPON_CATALOG = {
  main: entry({
    id: 'main', name: '3연장 주포', mountType: 'main', damage: HITS.main.damage, fireIntervalS: mainCycle, ...rates(HITS.main.damage, mainCycle, MAIN_SALVO.shots),
    blastRadiusM: HITS.main.splashRadiusM, minRangeM: 14, maxRangeM: 148, muzzleSpeed: 78, slewDeg: 28, tags: ['cannon'],
    prefer: { heavy: 2.4, light: 1.1, air: 0.45 }, color: 0xff7b2e,
  }),
  // 포드는 주포탑에 붙어 있어 선회속도가 포탑과 같다.
  pod: entry({
    id: 'pod', name: '미사일포드', mountType: 'pod', damage: HITS.podMissile.damage, fireIntervalS: podInterval, ...rates(HITS.podMissile.damage, podInterval),
    blastRadiusM: HITS.podMissile.splashRadiusM, minRangeM: 8, maxRangeM: 165, muzzleSpeed: 62, slewDeg: 28, tags: ['missile'],
  }),
  hmg: entry({
    id: 'hmg', name: '중기관총', damage: HITS.tracer.damage, fireIntervalS: .16, ...rates(HITS.tracer.damage, .16),
    blastRadiusM: HITS.tracer.splashRadiusM, minRangeM: 8, maxRangeM: 84, muzzleSpeed: 96, slewDeg: 135, tags: ['gun'],
    prefer: { light: 2.3, heavy: 1.2, air: 1.35 }, color: 0x4cc9f0,
  }),
  agl: entry({
    id: 'agl', name: '유탄발사기', defaultRoe: 'ground', damage: HITS.grenade.damage, fireIntervalS: .55, ...rates(HITS.grenade.damage, .55),
    blastRadiusM: HITS.grenade.splashRadiusM, minRangeM: 8, maxRangeM: 68, muzzleSpeed: 34, slewDeg: 115, tags: ['grenade'],
    prefer: { light: 2.2, heavy: 1.6, air: 0.12 }, color: 0xffd166,
  }),
  cram: entry({
    id: 'cram', name: 'C-RAM 발칸', damage: HITS.tracer.damage, fireIntervalS: .058, ...rates(HITS.tracer.damage, .058),
    blastRadiusM: HITS.tracer.splashRadiusM, minRangeM: 8, maxRangeM: 185, muzzleSpeed: 162, slewDeg: 265, tags: ['gun', 'airdefense'],
    prefer: { air: 3.8, light: 1.1, heavy: 0.55 }, color: 0x6df2ae,
  }),
  // 한 번에 두 문이 한 발씩 쏘고, 유도탄은 따로 센다. 발당 공격력과 RPM 은 기관포, DPS 는 유도탄까지다.
  kashtan: entry({
    id: 'kashtan', name: '카쉬탄 CIWS', damage: HITS.tracer.damage, fireIntervalS: .11,
    rpm: rates(HITS.tracer.damage, .11, 2).rpm, dps: +(2 * HITS.tracer.damage / .11 + HITS.missile.damage / KASHTAN_MISSILE.intervalS).toFixed(1),
    blastRadiusM: HITS.missile.splashRadiusM, minRangeM: 10, maxRangeM: kashtanReach, muzzleSpeed: 142, slewDeg: 215, tags: ['gun', 'missile', 'airdefense'],
    prefer: { air: 3.4, heavy: 1.4, light: 1.25 }, color: 0xc77dff,
  }),
  flamer: entry({
    id: 'flamer', name: '화염방사기', defaultRoe: 'ground', damage: FLAME.light, fireIntervalS: .052, ...rates(FLAME.light, .052),
    blastRadiusM: FLAME.ground.reachM, minRangeM: 4, maxRangeM: 40.8, slewDeg: 155, tags: ['flame'],
    prefer: { light: 3.1, heavy: 2.0, air: 0.05 }, color: 0xff5a1f,
  }),
  losat: locked({
    id: 'losat', note: '중전차 관통 직사 미사일', name: 'LOSAT 대전차 미사일', defaultRoe: 'ground', damage: HITS.losat.damage, fireIntervalS: 6, ...rates(HITS.losat.damage, 6),
    blastRadiusM: HITS.losat.splashRadiusM, minRangeM: 16, maxRangeM: 190, muzzleSpeed: 200, slewDeg: 70, tags: ['missile', 'antitank'],
    prefer: { heavy: 4.2, light: 0.8, air: 0.1 }, color: 0xfff1a8,
  }),
  // 한 번에 여섯 발을 차례로 올려 보내고 0.25초 뒤에 다시 여섯 발을 쏜다.
  mlrs: locked({
    id: 'mlrs', note: '곡사 6연발 공중폭발', name: '6연장 로켓', defaultRoe: 'ground', indirect: true, damage: HITS.mlrs.damage, fireIntervalS: rocketCycle, ...rates(HITS.mlrs.damage, rocketCycle, LOB.mlrs.shots),
    blastRadiusM: HITS.mlrs.splashRadiusM, minRangeM: 25, maxRangeM: rocketReach, muzzleSpeed: 46, slewDeg: 75, tags: ['rocket', 'airburst'],
    prefer: { light: 3.0, heavy: 1.2, air: 0.05 }, color: 0xff9f1c,
  }),
  autocannon30: locked({
    id: 'autocannon30', note: '고폭 쌍열 기관포', name: '30mm 쌍열 기관포', damage: HITS.autocannon30.damage, fireIntervalS: .24, ...rates(HITS.autocannon30.damage, .24),
    blastRadiusM: HITS.autocannon30.splashRadiusM, minRangeM: 8, maxRangeM: 118, muzzleSpeed: 120, slewDeg: 100, tags: ['gun', 'he'],
    prefer: { light: 2.6, heavy: 1.3, air: 2.2 }, color: 0x8ecae6,
  }),
  mortar120: locked({
    id: 'mortar120', note: '건물 너머 곡사 · 넓은 살상반경', name: '120mm 박격포', defaultRoe: 'ground', indirect: true, damage: HITS.mortar120.damage, fireIntervalS: 4.5, ...rates(HITS.mortar120.damage, 4.5),
    blastRadiusM: HITS.mortar120.splashRadiusM, minRangeM: 22, maxRangeM: 130, muzzleSpeed: 46, slewDeg: 60, tags: ['mortar'],
    prefer: { light: 2.4, heavy: 2.2, air: 0.05 }, color: 0xb5651d,
  }),
  flak20: locked({
    id: 'flak20', note: '4연장 공중 탄막', name: '20mm 4연장 대공포', damage: HITS.flak20.damage, fireIntervalS: .075, ...rates(HITS.flak20.damage, .075),
    blastRadiusM: HITS.flak20.splashRadiusM, minRangeM: 10, maxRangeM: flakReach, muzzleSpeed: 130, slewDeg: 190, tags: ['gun', 'airburst', 'airdefense'],
    prefer: { air: 3.6, light: 1.0, heavy: 0.2 }, color: 0x9aa5b1,
  }),
  tomahawk: locked({
    id: 'tomahawk', note: '수직 급강하 · 초대형 폭발', name: '토마호크 순항미사일', defaultRoe: 'ground', indirect: true, damage: HITS.tomahawk.damage, fireIntervalS: 14, ...rates(HITS.tomahawk.damage, 14),
    blastRadiusM: HITS.tomahawk.splashRadiusM, minRangeM: 45, maxRangeM: tomahawkReach, muzzleSpeed: CRUISE.tomahawk.climb, slewDeg: 40, tags: ['missile', 'cruise'],
    prefer: { heavy: 3.6, light: 1.6, air: 0.05 }, color: 0xffe3c2,
  }),
  // 한 발이 상공에서 자탄 다섯으로 갈라진다. DPS 는 자탄 다섯까지다.
  locaas: locked({
    id: 'locaas', note: '공중 분열 · 자탄 5발 개별 유도', name: 'LOCAAS 분열 미사일', defaultRoe: 'ground', indirect: true, damage: HITS.locaasDart.damage, fireIntervalS: 13, ...rates(HITS.locaasDart.damage, 13, CRUISE.locaas.darts),
    blastRadiusM: HITS.locaasDart.splashRadiusM, minRangeM: 40, maxRangeM: 240, muzzleSpeed: CRUISE.locaas.climb, slewDeg: 45, tags: ['missile', 'cruise'],
    prefer: { light: 3.0, heavy: 2.4, air: 0.05 }, color: 0x9be7ff,
  }),
  harop: locked({
    id: 'harop', note: '3기 상공 선회 · 위협 급강하', name: 'HAROP 자폭 드론', defaultRoe: 'ground', indirect: true, damage: HITS.harop.damage, fireIntervalS: 16, ...rates(HITS.harop.damage, 16, CRUISE.harop.shots),
    blastRadiusM: HITS.harop.splashRadiusM, minRangeM: 30, maxRangeM: 200, muzzleSpeed: CRUISE.harop.climb, slewDeg: 60, tags: ['drone', 'cruise'],
    prefer: { heavy: 3.2, light: 1.8, air: 0.05 }, color: 0xd4f77a,
  }),
};

// 화염의 탄속은 사거리에서 계산한다. 사거리 값은 위의 maxRangeM 한 곳이다.
WEAPON_CATALOG.flamer.muzzleSpeed = flameSpeed(WEAPON_CATALOG.flamer.maxRangeM);

/** 잔해 구매 가격. 근거는 짧은 길 한 바퀴의 적립량(design/BATTLE-CANON.md 「무장고」). */
export const COSTS = { hmg: 10000, agl: 10000, cram: 15000, kashtan: 20000, flamer: 12000, losat: 30000, mlrs: 30000, autocannon30: 25000, mortar120: 35000, flak20: 25000, tomahawk: 60000, locaas: 55000, harop: 50000 };
for (const [id, cost] of Object.entries(COSTS)) WEAPON_CATALOG[id].cost = cost;
/** 같은 부포를 가질 수 있는 최대 수. 자리 수와 같다. */
export const OWN_LIMIT = 5;

/** 고정 무장을 뺀 부포. */
export const SECONDARY_IDS = Object.keys(WEAPON_CATALOG).filter(id => WEAPON_CATALOG[id].mountType === 'hardpoint');
/** 부포 자리와 이름. */
export const SLOT_LABELS = { turret_front: '포탑 전방 중앙', turret_left: '포탑 좌측 상판', turret_rear: '포탑 후방 좌측', hull_left: '차체 좌측 스폰슨', hull_right: '차체 우측 스폰슨' };
export const SLOT_IDS = Object.keys(SLOT_LABELS);
/** 처음 끼운 자리. */
export const DEFAULT_LOADOUT = { turret_front: 'hmg', turret_left: 'agl', turret_rear: 'cram', hull_left: 'flamer', hull_right: 'kashtan' };
export const ROE_MODES = ['both', 'ground', 'air'];
/** 교전 규칙을 따로 고르는 포탑: 주포, 미사일포드, 부포 자리마다 하나. */
export const TURRET_IDS = ['main', 'pod', ...SLOT_IDS];
/** 그 포탑이 따를 교전 규칙. 고른 적 없는 자리는 끼운 무기의 첫 값을 쓴다. */
export function roeOf(roe, loadout, turret) {
  if (ROE_MODES.includes(roe[turret])) return roe[turret];
  return (WEAPON_CATALOG[turret] ?? WEAPON_CATALOG[loadout[turret]])?.defaultRoe ?? 'both';
}
