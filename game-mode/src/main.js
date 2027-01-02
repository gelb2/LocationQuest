// 기록: [게임 모드 계획](../../records/GAME-MODE-PLAN-20261219.md) · 원본 [ht_03_3_3d.html](../../references/Gemini/ht_03_3_3d.html)
import * as THREE from './compat/three.js';
import { late } from './late.js';
import { update } from './frame.js';
import { audio } from './audio/index.js';
import { camera, canvas, renderer, scene } from './scene.js';
import { barrels, tankRoot } from './tank/hull.js';
import { bindPointer } from './input/pointer.js';
import { rawStock } from './enemies/raw-stock.js';
import { prepareOrdnance } from './enemies/jets.js';
import { prepareProjectiles } from './weapons/guns.js';
import { projectiles, prepareBattleEffects } from './effects/spawn.js';
import { escortStage } from './escort/exhibit.js';
import { mountMusicPlayer } from './ui/music-player.js';
import { openLab } from './ui/lab.js';
import { collapseBuilding, destructibleBuildings } from './world/buildings.js';

const shots = prepareProjectiles(), ordnance = prepareOrdnance(), opponents = rawStock();
const closePointer = bindPointer(canvas);
const closeEffects = prepareBattleEffects(null, true);
window.addEventListener('pagehide', event => {
  if (!event.persisted) { closePointer(); shots.dispose(); ordnance.dispose(); opponents.dispose(); closeEffects(); closeLab(); }
});

let last = 0;
function animate(ts) {
  if (!last) last = ts;
  const real = (ts - last) / 1000;
  last = ts;
  update(ts, Math.min(0.05, real));
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

audio.attach(camera);
mountMusicPlayer();
const closeLab = openLab();

// 검수용: ?debug 로 열면 장면을 창에 내보낸다(원본과 새 판을 같은 방법으로 들여다보는 데 쓴다).
if (new URLSearchParams(location.search).has('debug')) window.__lq = { scene, camera, renderer, THREE, late, tankRoot, projectiles, barrels, audio, collapseBuilding, destructibleBuildings, escort: escortStage };
