import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { audio } from '../audio/index.js';
import { resetBuildings } from '../world/buildings.js';
import { fireSalvo, fireTurretMissilePod } from '../weapons/guns.js';
import { spawnCrushLineup } from '../enemies/meshes.js';
import { spawnFighterJetSortie } from '../enemies/jets.js';
import { clearAllEnemies, spawnEnemyWave } from '../enemies/combat.js';
import { fireSecondaryWeapons } from '../weapons/secondary-port.js';
import { keys, resetTankPosition, setEnemyFire, setMainAutoAim } from '../ui/panel.js';
import { driveKeys } from './drive-keys.js';
import { hardwareKeys } from './hardware-keys.js';
import { typing } from '../../../game-map/src/shared/typing.js';


const battle = document.body.matches('[data-battle], [data-battle-setup]');
const activeBattle = () => !battle || document.body.hasAttribute('data-battle');
const drive = driveKeys(keys);
const ways = { KeyW: 'w', ArrowUp: 'w', KeyS: 's', ArrowDown: 's', KeyA: 'a', ArrowLeft: 'a', KeyD: 'd', ArrowRight: 'd' };
/** 여는 동안 주행 키를 받지 않는 화면. 모두 열릴 때 제 안으로 초점을 옮긴다. */
const screens = '#battle-command[data-paused], #argos-archive, dialog';
let firing = false; // 스페이스를 쥐고 있다

// 앱이 알리는 외장 키도 아래의 키 처리로 온다. 짝을 먼저 걸러야 하므로 맨 앞에서 붙인다.
hardwareKeys(window, document);

// 데스크톱·태블릿 외장 키보드. 키는 원본 그대로이고, 브라우저 단축키(Cmd/Ctrl/Alt + 키: 새로고침·찾기·탭 이동)와
// 한글 입력 중 키, 버튼에 초점이 있을 때의 Space·Enter 는 건드리지 않는다.
window.addEventListener('keydown', e => {
  if (!activeBattle() || (battle && document.querySelector('#battle-command[data-paused]'))) { release(); return; }
  if (e.defaultPrevented || typing(e.target)) return;
  if (battle && document.getElementById('battle-navigation')?.open) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (e.code === 'Space' && e.target.closest?.('button, a, input, select, summary')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    // 다른 화면에서 누른 채 넘어온 되풀이로는 쏘지 않는다.
    if (e.repeat && !firing) return;
    firing = true;
    fireSalvo();
    return;
  }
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
  const way = ways[e.code];
  if (!way) return;
  e.preventDefault();
  // 창을 벗어났거나 전투를 나갔다 온 뒤에 이어지는 되풀이는 새로 누른 것이 아니다.
  if (e.repeat && !drive.has(way, e.code)) return;
  drive.set(way, e.code, true);
  audio.ensureDriveAudio();
  if (late.demoCruise) {
    late.demoCruise = false;
    document.getElementById('btn-drive').classList.remove('active');
  }
});
const release = () => { firing = false; for (const code in ways) drive.set(ways[code], code, false); };
window.addEventListener('keyup', e => {
  // macOS 는 Cmd 를 누른 동안 뗀 키의 keyup 을 보내지 않는다. 남은 S 가 W 를 지우지 않게 Cmd 를 떼면 모두 놓는다.
  if (e.key === 'Meta') release();
  if (e.code === 'Space') firing = false;
  if (ways[e.code]) drive.set(ways[e.code], e.code, false);
});
window.addEventListener('blur', release);
window.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
window.addEventListener('focusin', e => { if (typing(e.target) || e.target.closest?.(screens)) release(); });
