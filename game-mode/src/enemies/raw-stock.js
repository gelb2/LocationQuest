// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
// 시험실과 parts=1도 출격 전에 원형과 사본을 준비한다. 바퀴·부품은 합치지 않는다.
import { ReusePool } from '../reuse-pool.js';
import { enemies, enemyGroup, releaseWrecks } from './assets.js';
import { stationUnit } from './station.js';
import { rawStockPorts } from './stock-ports.js';
import { createEnemyMesh } from './meshes.js';
import { fleet, specOf } from './units/index.js';

function copyParts(base, layer) {
  const pairs = new Map();
  function duplicate(root) {
    const copy = root.clone(true), all = [];
    root.traverse(node => all.push(node));
    let i = 0;
    copy.traverse(node => pairs.set(all[i++], node));
  }
  duplicate(base.root);
  if (base.shadowMesh) duplicate(base.shadowMesh);
  const lookup = v => Array.isArray(v) ? v.map(lookup) : pairs.get(v) ?? v;
  const made = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, lookup(v)]));
  made.fill.material = made.fillMat = base.fillMat.clone();
  made.root.userData.unit = true;
  if (made.shadowMesh) made.shadowMesh.userData.unit = true;
  layer?.(made.root);
  if (made.shadowMesh) layer?.(made.shadowMesh);
  const detach = stationUnit(made, enemyGroup);
  made.renew = () => {
    for (const [like, obj] of pairs) {
      obj.position.copy(like.position);
      obj.quaternion.copy(like.quaternion);
      obj.scale.copy(like.scale);
      obj.visible = like.visible;
      obj.matrixWorldAutoUpdate = like.matrixWorldAutoUpdate;
      if (obj.isMesh) obj.material = obj === made.fill ? made.fillMat : like.material;
      if (obj.isInstancedMesh) {
        obj.instanceMatrix.array.set(like.instanceMatrix.array);
        obj.instanceMatrix.needsUpdate = true;
      }
    }
    made.fillMat.color.copy(base.fillMat.color);
    made.state.waveLevel = undefined;
  };
  made.dispose = () => {
    detach();
    for (const obj of pairs.values()) if (obj.isInstancedMesh) obj.dispose();
    made.fillMat.dispose();
  };
  return made;
}

function retire(made) {
  const i = enemies.indexOf(made.state);
  if (i >= 0) {
    for (let j = i + 1; j < enemies.length; j++) enemies[j - 1] = enemies[j];
    enemies.pop();
  }
  made.state.alive = false;
  made.root.visible = false;
  if (made.shadowMesh) made.shadowMesh.visible = false;
  releaseWrecks(made.owns);
}

export function rawStock(layer, frame) {
  const { buildFighterJetMesh, openEnemySession } = rawStockPorts;
  const bins = new Map();
  function takeUnit(kind, spec = specOf(kind)) {
    const made = bins.get(spec.id).dequeue();
    made.renew();
    return made;
  }
  const closeEnemySession = openEnemySession(takeUnit);
  function dispose() {
    closeEnemySession();
    for (const pool of bins.values()) for (const made of pool.items) {
      retire(made);
      made.dispose();
    }
    bins.clear();
  }
  try {
    for (const [kind, specs] of Object.entries(fleet)) for (const spec of specs) {
      const base = kind === 'jet' ? buildFighterJetMesh(0, spec) : createEnemyMesh(kind, 0, spec);
      frame?.(base, spec.id);
      // 시험실의 보통 웨이브에는 대표 기종만 나온다. 다른 기종은 하나씩 전시한다.
      const count = layer ? (kind === 'air' ? 8 : 7) : spec === specs[0] ? 16 : 1;
      bins.set(spec.id, new ReusePool(count, () => {
        const made = copyParts(base, layer);
        made.owns = obj => obj === made.root || obj === made.turretGrp;
        return made;
      }, retire));
    }
  } catch (error) { dispose(); throw error; }
  return { dispose, roll() {}, collect() {} };
}
