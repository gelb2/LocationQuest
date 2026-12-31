// 정본: [지도 전투](../../../design/BATTLE-CANON.md#웨이브)
// 적의 사격: 전차의 주포와 기관총, 장갑차의 기관포와 대전차 미사일, 헬기의 기수 포와 로켓.
import { rulePorts } from './rule-ports.js';

const foePoint = { x: 0, y: 0, z: 0 };

/** 사거리에 든 적이 표적을 쏜다. `turretYawErr` 는 포탑이 표적까지 더 돌아야 할 각이다. */
export function fireAtFoe(e, foeAt, foeY, distToPlayer, turretYawErr, dt) {
  const { random } = rulePorts;
  const atten = Math.max(0.08, Math.min(0.62, 1.15 - distToPlayer / 118));
  const spread = e.waveLevel?.spread ?? 1;
  foePoint.x = foeAt.x + (random() - 0.5) * 3.8 * spread;
  foePoint.y = foeY + (random() - 0.5) * 2.4 * spread;
  foePoint.z = foeAt.z + (random() - 0.5) * 3.8 * spread;
  if (e.kind === 'heavy') {
    fireTankCannon(e, atten, turretYawErr, dt);
    fireTankMachineGuns(e, atten, distToPlayer, turretYawErr, dt);
  } else if (e.kind === 'light') {
    fireAutocannon(e, atten, spread, distToPlayer, turretYawErr, dt);
    launchMissile(e, atten, turretYawErr, dt);
  } else if (e.kind === 'air') {
    fireChinGun(e, atten, spread, dt);
    launchRocket(e, atten, dt);
  }
}

function fireTankCannon(e, atten, turretYawErr, dt) {
  const { fire, state, random } = rulePorts;
  e.mainFireCd -= dt;
  if (e.mainFireCd <= 0 && turretYawErr < 0.24) {
    e.mainFireCd = state.attackDelay(3.5, 5.1, e.waveLevel, random());
    e.barrelRecoil = 1.0;
    e.hullRock = Math.min(0.14, e.hullRock + 0.11);
    e.muzzleFlashLife = 1.0;
    e.smokeTimer = 2.6;
    fire.tankCannon(e, foePoint, atten);
  }
}

function fireTankMachineGuns(e, atten, distToPlayer, turretYawErr, dt) {
  const { fire, random } = rulePorts;
  if (e.mgBurstLeft > 0) {
    e.mgShotCd -= dt;
    if (e.mgShotCd <= 0) {
      e.mgBurstLeft--;
      e.mgShotCd = 0.11;
      e.mgFlashLife = 1.0;
      fire.tankMachineGun(e, foePoint, atten, distToPlayer);
    }
  } else {
    e.mgBurstCd -= dt;
    if (e.mgBurstCd <= 0 && turretYawErr < 0.35) {
      e.mgBurstLeft = 5;
      e.mgShotCd = 0;
      e.mgBurstCd = 2.4 + random() * 1.8;
    }
  }
}

/** 30mm 기관포. 한 발마다 반동과 탄피가 있다. */
function fireAutocannon(e, atten, spread, distToPlayer, turretYawErr, dt) {
  const { fire, state, random } = rulePorts;
  if (e.mgBurstLeft > 0) {
    e.mgShotCd -= dt;
    if (e.mgShotCd <= 0) {
      e.mgBurstLeft--;
      e.mgShotCd = 0.15;
      e.barrelRecoil = 1.0;
      e.hullRock = Math.min(0.055, e.hullRock + 0.025);
      e.muzzleFlashLife = 1.0;
      e.mgFlashLife = 0.8;
      fire.autocannon(e, foePoint, atten, spread, distToPlayer);
    }
  } else {
    e.mgBurstCd -= dt;
    if (e.mgBurstCd <= 0 && turretYawErr < 0.28) {
      e.mgBurstLeft = 4;
      e.mgShotCd = 0;
      e.mgBurstCd = state.attackDelay(2.0, 3.4, e.waveLevel, random());
    }
  }
}

function launchMissile(e, atten, turretYawErr, dt) {
  const { fire, random } = rulePorts;
  e.rocketCd -= dt;
  if (e.rocketCd <= 0 && turretYawErr < 0.30) {
    e.rocketCd = 6.2 + random() * 2.6;
    e.rocketParity = (e.rocketParity + 1) % 2;
    fire.missile(e, foePoint, atten);
  }
}

function fireChinGun(e, atten, spread, dt) {
  const { fire, state, random } = rulePorts;
  if (fire.hasChinGun(e) && e.mgBurstLeft > 0) {
    e.mgShotCd -= dt;
    if (e.mgShotCd <= 0) {
      e.mgBurstLeft--;
      e.mgShotCd = 0.10;
      e.barrelRecoil = 1.0;
      e.muzzleFlashLife = 1.0;
      fire.chinGun(e, foePoint, atten, spread);
    }
  } else if (fire.hasChinGun(e)) {
    e.mgBurstCd -= dt;
    if (e.mgBurstCd <= 0) {
      e.mgBurstLeft = 5;
      e.mgShotCd = 0;
      e.mgBurstCd = state.attackDelay(2.0, 3.5, e.waveLevel, random());
    }
  }
}

function launchRocket(e, atten, dt) {
  const { fire, random } = rulePorts;
  e.rocketCd -= dt;
  if (e.rocketCd <= 0) {
    e.rocketCd = 5.2 + random() * 2.2;
    e.rocketParity = (e.rocketParity + 1) % 2;
    fire.rocket(e, foePoint, atten);
  }
}

/** 적이 함께 쓰는 총구 빛 하나를 끈다. */
export function fadeMuzzleLight(dt) {
  rulePorts.fire.fadeLight(dt);
}
