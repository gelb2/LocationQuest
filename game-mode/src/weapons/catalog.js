// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 무기 수치의 한 곳. 전투(발사·탄속·피해·화력관제)와 무장고 화면이 같은 값을 읽는다. 다른 모듈을 부르지 않는다.

/** 탄 종류마다의 피해. `splash` 가 0이면 둘레 피해가 없다. 카쉬탄·C-RAM·중기관총의 탄은 같은 `tracer` 다. */
export const HITS = {
  main: { damage: 95, jetDamage: 95, splash: 65, splashRadiusM: 8.5, buildingDamage: 155, splashBuildingDamage: 95 },
  podMissile: { damage: 68, jetDamage: 80, splash: 42, splashRadiusM: 6.5, buildingDamage: 95 },
  missile: { damage: 18, jetDamage: 42, splash: 6, splashRadiusM: 5.0, buildingDamage: 20 },
  grenade: { damage: 6, jetDamage: 6, splash: 4, splashRadiusM: 4.2, buildingDamage: 12 },
  tracer: { damage: 1.5, jetDamage: 4.5, splash: 0, splashRadiusM: 0, buildingDamage: 2 },
};
/** 화염 줄기 하나와 바닥에 남는 불(0.25초마다)의 피해. */
export const FLAME = { light: 3.2, heavy: 1.8, air: 2.0, building: 4.5, ground: { light: 2.4, other: 1.1, reachM: 2.2 } };

/** 주포 일제사격: 세 문이 `gapS` 간격으로 쏘고 반동이 1초에 `recoilPerSecond` 만큼 돌아와야 다시 쏜다. */
export const MAIN_SALVO = { shots: 3, gapS: .22, recoilPerSecond: 2.1 };
/** 미사일 포드: 네 발을 채우고 1초에 `rechargePerSecond` 발씩 다시 찬다. */
export const POD = { gauge: 4, rechargePerSecond: .36, jetRangeM: 225 };
/** 카쉬탄의 유도탄: 지상·헬기와 전투기에 쏘는 간격(초). */
export const KASHTAN_MISSILE = { speed: 86, intervalS: 2.4, jetIntervalS: 1.15 };

// 연사 무기의 분당 발수와 초당 피해는 있는 값에서 계산한다.
const rates = (damage, fireIntervalS, shots = 1) => ({ rpm: Math.round(60 * shots / fireIntervalS), dps: +(damage * shots / fireIntervalS).toFixed(1) });
const entry = item => ({ mountType: 'hardpoint', defaultOwned: 1, cost: 0, defaultRoe: 'both', ...item });
const mainCycle = +((MAIN_SALVO.shots - 1) * MAIN_SALVO.gapS + 1 / MAIN_SALVO.recoilPerSecond).toFixed(3);
const podInterval = +(1 / POD.rechargePerSecond).toFixed(3);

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
    blastRadiusM: HITS.missile.splashRadiusM, minRangeM: 10, maxRangeM: 205, muzzleSpeed: 142, slewDeg: 215, tags: ['gun', 'missile', 'airdefense'],
    prefer: { air: 3.4, heavy: 1.4, light: 1.25 }, color: 0xc77dff,
  }),
  flamer: entry({
    id: 'flamer', name: '화염방사기', defaultRoe: 'ground', damage: FLAME.light, fireIntervalS: .052, ...rates(FLAME.light, .052),
    blastRadiusM: FLAME.ground.reachM, minRangeM: 4, maxRangeM: 34, muzzleSpeed: 34, slewDeg: 155, tags: ['flame'],
    prefer: { light: 3.1, heavy: 2.0, air: 0.05 }, color: 0xff5a1f,
  }),
};

/** 고정 무장을 뺀 부포. */
export const SECONDARY_IDS = Object.keys(WEAPON_CATALOG).filter(id => WEAPON_CATALOG[id].mountType === 'hardpoint');
export const SLOT_IDS = ['turret_front', 'turret_left', 'turret_rear', 'hull_left', 'hull_right', 'hull_engine'];
/** 처음 끼운 자리. */
export const DEFAULT_LOADOUT = { turret_front: 'hmg', turret_left: 'agl', turret_rear: 'cram', hull_left: 'flamer', hull_right: 'kashtan', hull_engine: null };
export const ROE_MODES = ['both', 'ground', 'air'];
