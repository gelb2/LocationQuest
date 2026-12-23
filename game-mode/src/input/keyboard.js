import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { audio } from '../audio/index.js';
import { resetBuildings } from '../world/buildings.js';
import { fireSalvo, fireTurretMissilePod } from '../weapons/guns.js';
import { spawnCrushLineup } from '../enemies/meshes.js';
import { spawnFighterJetSortie } from '../enemies/jets.js';
import { clearAllEnemies, fireSecondaryWeapons, spawnEnemyWave } from '../enemies/combat.js';
import { keys, resetTankPosition, setEnemyFire, setMainAutoAim } from '../ui/panel.js';


const battle = document.body.matches('[data-battle], [data-battle-setup]');
const activeBattle = () => !battle || document.body.hasAttribute('data-battle');

// 데스크톱·태블릿 외장 키보드. 키는 원본 그대로이고, 브라우저 단축키(Cmd/Ctrl/Alt + 키: 새로고침·찾기·탭 이동)와
// 한글 입력 중 키, 버튼에 초점이 있을 때의 Space·Enter 는 건드리지 않는다.
window.addEventListener('keydown', e => {
  if (!activeBattle() || e.defaultPrevented || (battle && document.querySelector('#battle-command[data-paused]'))) return;
  if (battle && document.getElementById('battle-navigation')?.open) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (e.code === 'Space' && e.target.closest?.('button, a, input, select, summary')) return;
  if (e.code === 'Space') { e.preventDefault(); fireSalvo(); return; }
  if (e.code === 'KeyQ') { e.preventDefault(); if (!e.repeat) fireTurretMissilePod(); return; }
  if (battle && e.code === 'KeyR') {
    e.preventDefault();
    if (!e.repeat) window.dispatchEvent(new Event('lq:next-target'));
    return;
  }
  if (!battle || document.body.hasAttribute('data-battle-lab')) {
    if (e.code === 'KeyF') { e.preventDefault(); fireSecondaryWeapons(); return; }
    if (e.code === 'KeyR') { e.preventDefault(); resetTankPosition(); return; }
    if (e.code === 'KeyT') { e.preventDefault(); setMainAutoAim(!late.mainAutoAim); return; }
    if (e.code === 'KeyV') { e.preventDefault(); setEnemyFire(!late.enemyFireEnabled); return; }
    if (e.code === 'KeyE') { e.preventDefault(); spawnEnemyWave(); return; }
    if (e.code === 'KeyJ') { e.preventDefault(); spawnFighterJetSortie(0); return; }
    if (e.code === 'KeyC') { e.preventDefault(); spawnCrushLineup(); return; }
    if (e.code === 'KeyB') { e.preventDefault(); resetBuildings(); return; }
    if (e.code === 'KeyK') { e.preventDefault(); clearAllEnemies(); return; }
  }
  let drove = false;
  if (e.code === 'KeyW' || e.code === 'ArrowUp')    { keys.w = true; drove = true; }
  if (e.code === 'KeyS' || e.code === 'ArrowDown')  { keys.s = true; drove = true; }
  if (e.code === 'KeyA' || e.code === 'ArrowLeft')  { keys.a = true; drove = true; }
  if (e.code === 'KeyD' || e.code === 'ArrowRight') { keys.d = true; drove = true; }
  if (drove) {
    e.preventDefault();
    audio.ensureDriveAudio();
    if (late.demoCruise) {
      late.demoCruise = false;
      document.getElementById('btn-drive').classList.remove('active');
    }
  }
});
const release = () => { keys.w = keys.s = keys.a = keys.d = false; };
window.addEventListener('keyup', e => {
  // macOS 는 Cmd 를 누른 동안 뗀 키의 keyup 을 보내지 않는다. 남은 S 가 W 를 지우지 않게 Cmd 를 떼면 모두 놓는다.
  if (e.key === 'Meta') release();
  if (e.code === 'KeyW' || e.code === 'ArrowUp')    keys.w = false;
  if (e.code === 'KeyS' || e.code === 'ArrowDown')  keys.s = false;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft')  keys.a = false;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.d = false;
});
window.addEventListener('blur', release);
