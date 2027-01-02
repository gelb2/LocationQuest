// 정본: [지도 전투 정본](../../design/BATTLE-CANON.md) · 기록: [게임 모드 계획](../../records/GAME-MODE-PLAN-20261219.md) · 원본 [ht_03_3_3d.html](../../references/Gemini/ht_03_3_3d.html)
import './compat/three.js';
import { late } from './late.js';
import { field } from './field/hook.js';
// 모듈은 원본 스크립트의 위에서 아래 순서대로 실행해야 한다.
import './textures/armor-pbr.js';
import './audio/index.js';
import './scene.js';
import './world/terrain.js';
import './field/player-start.js';
import './tank/materials.js';
import './tank/hull.js';
import './tank/modules.js';
import './world/buildings.js';
import './world/city.js';
import './input/pointer.js';
import './effects/spawn.js';
import './weapons/guns.js';
import './field/enemy-load.js';
import './enemies/meshes.js';
import './field/enemy-factory.js';
import { buildFighterJetMesh } from './enemies/jet-art.js';
import { configureOrdnance } from './enemies/jets.js';
import { damageEnemy } from './enemies/combat.js';
import './effects/update.js';
import './tank/steering.js';
import './ui/panel.js';
import './input/keyboard.js';
import './input/mode.js';
import { stepMainTrigger } from './input/touch.js';
import './field/player-load.js';
import './ui/player-controls.js';
import { createFrameStep } from './field/frame-step.js';
import { placeAimRings, writeAimMode } from './ui/aim-rings.js';
import { say, tint } from './ui/dials.js';
import { fcsTelemetryEl, sunOffset } from './ui/panel.js';
import { configureRawStock } from './enemies/stock-ports.js';
import { openEnemySession } from './field/enemy-session.js';
import { createEnemyOrdnance } from './field/enemy-flight.js';
import { fireSecondaryWeapons, fireSingleSecondary } from './field/secondary.js';
import { configureSecondary } from './weapons/secondary-port.js';

export { releaseMain } from './input/touch.js';

configureRawStock({ buildFighterJetMesh, openEnemySession });
configureOrdnance(createEnemyOrdnance);
configureSecondary({ fireSingleSecondary, fireSecondaryWeapons });
late.damageEnemy = damageEnemy;

const advance = createFrameStep({ sunOffset, writeFireControl, placeAimRings, writeAimMode });

// 한 번의 갱신. 원본 화면(main.js)과 도시 지도(game-map/src/battle)가 같은 함수를 부른다. 둘 다 그림마다 한 번 부른다.
export function update(ts, dt) {
  const panel = !field.ready || document.body.hasAttribute('data-battle-lab');
  advance(ts, dt, panel);
  stepMainTrigger();
}

function writeFireControl(alive, sideGuns) {
  const mainTxt = late.mainAutoAim ? (late.mainTarget ? `자동교전(#${late.mainTarget.id})` : '사거리 적 없음·정위치복귀') : '수동조준';
  say(fcsTelemetryEl, `화력관제: 적 ${alive}기 · 압사 ${late.crushKillCount}기 · 주포[${mainTxt}] · 부포 ${sideGuns.engaging}/${sideGuns.mounted}`);
  tint(fcsTelemetryEl, alive > 0 && (sideGuns.engaging > 0 || late.mainTarget) ? '#ffae52' : '#8fd4a4');
}
