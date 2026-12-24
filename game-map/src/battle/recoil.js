// 주포를 쏠 때의 진동. 포 세 문이 저마다 세기·방향·길이가 조금씩 다르다. 원본의 값(화면 떨림 0.18, 차체 들림 0.028)은 시안 화면에 그대로 남는다.
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';

// shake: 화면 떨림, rock: 차체 들림(라디안), side·up: 화면이 밀리는 방향과 크기(m), hz: 떨리는 빠르기, lasts: 줄어드는 시간(초), roll: 차체가 기우는 속도
export const guns = [
  { name: '오른쪽', shake: .22, rock: .038, side: -.20, up: .20, hz: 9.4, lasts: .30, roll: -.085 },
  { name: '가운데', shake: .25, rock: .044, side: .03, up: .30, hz: 7.8, lasts: .38, roll: .012 },
  { name: '왼쪽', shake: .23, rock: .040, side: .23, up: .18, hz: 10.3, lasts: .27, roll: .095 },
];
// 신의 지팡이가 떨어졌을 때의 진동.
const quake = { side: .3, up: .62, hz: 5.2, lasts: .5 };
export const most = { shake: .6, rock: .11 };

/** 포신이 하나인 호위전차는 가운데 포의 값으로 흔들린다. 화면은 흔들지 않는다. */
export function rockUnit(unit) {
  const [, gun] = guns;
  unit.hullRock = Math.min(most.rock, unit.hullRock + gun.rock);
  unit.rollVel += gun.roll;
}

export function wireRecoil() {
  const kicks = [...guns, quake].map(gun => ({ gun, age: Infinity })), out = { side: 0, up: 0 };
  field.fireShake = i => {
    const gun = guns[i];
    late.hullRock = Math.min(most.rock, late.hullRock + gun.rock);
    late.camShake = Math.min(most.shake, late.camShake + gun.shake);
    late.steeringPolicy.rollVel += gun.roll;
    kicks[i].age = 0;
  };
  field.rockUnit = rockUnit;
  field.quake = () => { kicks[guns.length].age = 0; };
  /** 이번 걸음에 화면이 밀리는 양. 먼저 세게 밀렸다가 떨며 돌아온다. */
  field.kick = dt => {
    out.side = out.up = 0;
    for (const kick of kicks) {
      if (kick.age > 2) continue;
      kick.age += dt;
      const { gun } = kick, wave = Math.cos(kick.age * gun.hz * 2 * Math.PI) * Math.exp(-kick.age / gun.lasts) * Math.min(1, kick.age * 40);
      out.side += gun.side * wave; out.up += gun.up * wave;
    }
    field.argos?.offset(out);
    return out;
  };
}
