// 정본: [무장고 저장](../../design/BATTLE-CANON.md#무장고)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { WEAPON_CATALOG } from '../../game-mode/src/weapons/catalog.js';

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
  '../weapons/guns.js': `export const fireTurretMissilePod = null, matchesTargetMode = () => true, weaponTargetModes = ${JSON.stringify(Object.fromEntries(Object.values(WEAPON_CATALOG).map(({ id, defaultRoe }) => [id, defaultRoe])))}`,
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
const mount = (...ids) => weaponModules.splice(0, Infinity, ...ids.map(id => ({ userData: { id, slot: {} } })), { userData: { id: 'losat', slot: null } });

test('사격 값은 주포·포드와 장착한 부포만 센다', () => {
  mount('hmg', 'cram');
  panel.applyTargetModes({ main: 'air', pod: 'air', hmg: 'air', cram: 'air', losat: 'ground', agl: 'ground' });
  assert.equal(panel.targetMode(), 'air');
  assert.deepEqual(panel.countedWeapons(), ['main', 'pod', 'hmg', 'cram'].sort((a, b) => Object.keys(WEAPON_CATALOG).indexOf(a) - Object.keys(WEAPON_CATALOG).indexOf(b)));
  mount('hmg', 'cram', 'agl');
  assert.equal(panel.targetMode(), 'mixed');
});

test('전투에서 고른 규칙은 바꾼 무기만 무장고에 넘기고 옛 자리에 적지 않는다', t => {
  const given = [];
  globalThis.localStorage = { getItem: () => null, setItem: (key, value) => values.set(key, value) };
  t.after(() => { delete globalThis.localStorage; late.roeChanged = undefined; });
  values.clear();
  late.roeChanged = modes => given.push(modes);
  panel.applyTargetModes({ hmg: 'both' });
  panel.cycleTargetMode('hmg');
  assert.deepEqual(given, [{ hmg: 'ground' }]);
  panel.setTargetMode('air');
  assert.deepEqual(Object.keys(given[1]).sort(), Object.keys(WEAPON_CATALOG).sort());
  assert.equal(values.has(legacy), false);
  // 무장고가 없는 시험실은 제 자리에 적는다.
  late.roeChanged = undefined;
  panel.cycleTargetMode('hmg');
  assert.equal(JSON.parse(values.get(legacy)).hmg, 'both');
});
