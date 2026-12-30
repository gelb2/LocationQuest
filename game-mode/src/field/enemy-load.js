import { enemies, enemyGroup, enemySharedMuzzleLight, fcsLinesGroup, prepareEnemyAssets } from '../enemies/assets.js';
import { late } from '../late.js';
import { scene } from '../scene.js';
import { pbr } from '../tank/materials.js';
import { weaponModules } from '../tank/modules.js';
import { WEAPON_CATALOG } from '../weapons/catalog.js';

const specs = Object.fromEntries(Object.values(WEAPON_CATALOG).filter(w => w.mountType !== 'pod').map(w =>
  [w.id, { minRange: w.minRangeM, maxRange: w.maxRangeM, prefer: w.prefer, color: w.color, slewDeg: w.slewDeg, cd: w.fireIntervalS, indirect: w.indirect }]));

scene.add(enemyGroup);
scene.add(fcsLinesGroup);
scene.add(enemySharedMuzzleLight);
const armModule = prepareEnemyAssets({ normalMap: pbr.normalMap, specs, modules: weaponModules });

let enemySharedMuzzleLightLife = 0;
Object.defineProperty(late, 'enemySharedMuzzleLightLife', { get: () => enemySharedMuzzleLightLife, set: v => { enemySharedMuzzleLightLife = v; }, enumerable: true });

late.enemies = enemies;

let crushKillCount = 0;
Object.defineProperty(late, 'crushKillCount', { get: () => crushKillCount, set: v => { crushKillCount = v; }, enumerable: true });
let enemySeq = 1;
Object.defineProperty(late, 'enemySeq', { get: () => enemySeq, set: v => { enemySeq = v; }, enumerable: true });
let mainAutoAim = true;
Object.defineProperty(late, 'mainAutoAim', { get: () => mainAutoAim, set: v => { mainAutoAim = v; }, enumerable: true });
let showFcsLines = true;
Object.defineProperty(late, 'showFcsLines', { get: () => showFcsLines, set: v => { showFcsLines = v; }, enumerable: true });
let enemyFireEnabled = true;
Object.defineProperty(late, 'enemyFireEnabled', { get: () => enemyFireEnabled, set: v => { enemyFireEnabled = v; }, enumerable: true });
let mainTarget = null;
Object.defineProperty(late, 'mainTarget', { get: () => mainTarget, set: v => { mainTarget = v; }, enumerable: true });

late.armModule = armModule;
