// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 검사 도구가 전투를 읽는 손잡이 `window.__battle`. 치트 빌드에만 들어가고 운영 빌드의 `?debug` 로는 열리지 않는다.
import * as meshes from '../../../game-mode/src/enemies/meshes.js';
import * as jets from '../../../game-mode/src/enemies/jets.js';
import * as jetArt from '../../../game-mode/src/enemies/jet-art.js';
import * as combat from '../../../game-mode/src/enemies/combat.js';
import * as secondary from '../../../game-mode/src/field/secondary.js';
import * as assets from '../../../game-mode/src/enemies/assets.js';
import * as hull from '../../../game-mode/src/tank/hull.js';
import * as guns from '../../../game-mode/src/weapons/guns.js';
import * as effects from '../../../game-mode/src/effects/spawn.js';
import * as buildings from '../../../game-mode/src/world/buildings.js';

/** 주소에 `debug` 가 있으면 전투가 모은 전체를 건다. 없으면 지도와 전투장의 진단만 걸고, 이미 있는 `__battle` 은 덮지 않는다. 전투를 치울 때 자기가 건 것만 거둔다. */
export function openInspector({ battle, inspect, lifetime }) {
  const debug = new URLSearchParams(location.search).has('debug');
  if (!debug && window.__battle) return;
  const handle = debug
    ? inspect({ ...meshes, ...jets, ...jetArt, ...combat, ...secondary, ...assets, ...hull, ...guns, ...effects, ...buildings })
    : battle.diagnostics();
  window.__battle = handle;
  lifetime.defer(() => { if (window.__battle === handle) delete window.__battle; });
}
