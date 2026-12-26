// 정본: [무장고 저장](../../design/BATTLE-CANON.md#무장고)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { DEFAULT_LOADOUT, TURRET_IDS, roeOf } from '../../game-mode/src/weapons/catalog.js';

const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const node = 'new Proxy(function () {}, { get: (_, key) => key === Symbol.iterator ? undefined : () => {} })';
const names = {
  '../compat/three.js': 'export { Vector3 } from ' + JSON.stringify(import.meta.resolve('three')),
  '../late.js': 'export const late = {}', '../field/hook.js': 'export const field = {}', '../audio/index.js': 'export const audio = {}',
  '../scene.js': `export const camera = ${node}, renderer = ${node}, hemi = null, scene = null, sun = null`,
  '../tank/materials.js': 'export const normalDebugMat = null, wireDebugMat = null', '../tank/hull.js': 'export const tankRoot = null',
  '../tank/modules.js': 'export const weaponModules = []', '../world/buildings.js': 'export const refBuildings = null, resetBuildings = null',
  '../world/city.js': 'export const origMaterials = new Map()',
  '../input/pointer.js': 'export const lblPitchEl = {}, slPitchEl = {}, setAimMode = null',
  '../weapons/guns.js': `export const fireTurretMissilePod = null, matchesTargetMode = (mode, e) => mode === 'both' || (mode === 'air') === (e.kind === 'air'), turretModes = ${JSON.stringify(Object.fromEntries(TURRET_IDS.map(id => [id, roeOf({}, DEFAULT_LOADOUT, id)])))}`,
  '../enemies/assets.js': 'export const fcsLinesGroup = null', '../enemies/meshes.js': 'export const spawnCrushLineup = null',
  '../enemies/jets.js': 'export const spawnFighterJetSortie = null', '../enemies/combat.js': 'export const clearAllEnemies = null, spawnEnemyWave = null',
  '../tank/steering.js': 'export const steeringPolicy = null', '../landscape.js': 'export const screenHeight = () => 1, screenWidth = () => 1',
};
const urls = Object.fromEntries(Object.entries(names).map(([id, source]) => [id, data(source)]));
const hook = registerHooks({
  resolve(id, context, next) {
    return context.parentURL?.endsWith('/ui/panel.js') && urls[id] ? { shortCircuit: true, url: urls[id] } : next(id, context);
  },
});
const values = new Map();
globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
globalThis.window = new EventTarget();
globalThis.document = { getElementById: () => ({ classList: {}, closest: () => ({ querySelectorAll: () => [] }) }), querySelectorAll: () => [] };
const panel = await import('../../game-mode/src/ui/panel.js').finally(() => hook.deregister());
const { late } = await import(urls['../late.js']), { weaponModules } = await import(urls['../tank/modules.js']);
delete globalThis.localStorage; delete globalThis.window;

const legacy = 'lq.weaponTargetModes';
const all = { turret_front: null, turret_left: null, turret_rear: null, hull_left: null, hull_right: null };
const mount = loadout => weaponModules.splice(0, Infinity, ...Object.entries(loadout).map(([slot, id]) => ({ userData: { id, slot: { id: slot }, target: null } })), { userData: { id: 'losat', slot: null } });

test('사격 값은 주포·포드와 무기를 끼운 자리만 센다', () => {
  const loadout = { ...all, turret_front: 'hmg', turret_rear: 'cram' };
  mount({ turret_front: 'hmg', turret_rear: 'cram' });
  panel.applyTargetModes({ main: 'air', pod: 'air', turret_front: 'air', turret_rear: 'air', hull_left: 'ground' }, loadout);
  assert.equal(panel.targetMode(), 'air');
  assert.deepEqual(TURRET_IDS.filter(panel.turretWeapon), ['main', 'pod', 'turret_front', 'turret_rear']);
  mount({ turret_front: 'hmg', turret_rear: 'cram', hull_left: 'agl' });
  assert.equal(panel.targetMode(), 'mixed');
});

test('같은 부포를 두 자리에 끼우고 한 자리의 규칙을 바꾸면 그 자리만 바뀌고 그 자리의 표적만 놓는다', () => {
  mount({ turret_front: 'hmg', turret_left: 'hmg' });
  panel.applyTargetModes({}, { ...all, turret_front: 'hmg', turret_left: 'hmg' });
  const jet = { kind: 'air' };
  for (const { userData } of weaponModules) userData.target = jet;
  panel.cycleTargetMode('turret_front');
  assert.deepEqual([panel.turretModes.turret_front, panel.turretModes.turret_left], ['ground', 'both']);
  assert.deepEqual(weaponModules.map(({ userData }) => userData.target), [null, jet, jet]);
});

test('전투에서 고른 규칙은 바꾼 포탑만 무장고에 넘기고 옛 자리에 적지 않는다', t => {
  const given = [];
  globalThis.localStorage = { getItem: () => null, setItem: (key, value) => values.set(key, value) };
  t.after(() => { delete globalThis.localStorage; late.roeChanged = undefined; });
  values.clear();
  late.roeChanged = modes => given.push(modes);
  panel.applyTargetModes({ turret_front: 'both' }, all);
  panel.cycleTargetMode('turret_front');
  assert.deepEqual(given, [{ turret_front: 'ground' }]);
  panel.setTargetMode('air');
  assert.deepEqual(Object.keys(given[1]), TURRET_IDS);
  assert.equal(values.has(legacy), false);
  // 무장고가 없는 시험실은 제 자리에 적는다.
  late.roeChanged = undefined;
  panel.cycleTargetMode('turret_front');
  assert.equal(JSON.parse(values.get(legacy)).turret_front, 'both');
});
