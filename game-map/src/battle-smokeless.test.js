// 정본: [지도 전투](../../design/BATTLE-CANON.md)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';

globalThis.location = { search: '?battle&nosmoke=1' };
globalThis.document = { body: { hasAttribute: () => false } };
const hook = registerHooks({ resolve(id, context, next) {
  if (!context.parentURL?.endsWith('/battle/smoke.js') || /(?:field\/hook|effect-view)\.js$/.test(id)) return next(id, context);
  const names = { 'index.js': 'audio', 'spawn.js': 'spawnImpactExplosion', 'assets.js': 'enemies, crushedWrecks', 'buildings.js': 'concreteDebris, damageBuilding, fracturedChunks', 'late.js': 'late', 'combat.js': 'damageEnemy', 'floors.js': 'apartFloors, roofAt, soffitAt', 'salvo.js': 'makeSalvo', 'salvo-body.js': 'openMissiles', 'salvo-paint.js': 'salvoPaint', 'dust.js': 'makeDust', 'flames.js': 'makeFlames, noiseMap', 'flak.js': 'makeFlak', 'ford-effects.js': 'fordEffects', 'lifetime.js': 'ownEffects', 'rods.js': 'makeRods, rods, rodStrike', 'precision-draw.js': 'openPrecisionDraw', 'precision-strike.js': 'makePrecision' };
  return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(`export const ${names[id.split('/').at(-1)].split(', ').map(name => name + ' = null').join(', ')}`) };
} });
const [{ clearSmoke }, { field }] = await Promise.all([
  import('./battle/smoke.js'), import('../../game-mode/src/field/hook.js'),
]).finally(() => hook.deregister());

const named = name => Object.assign(new T.Mesh(), { name });

test('nosmoke=1 은 연기와 불길만 빼고 전투를 닫으면 되돌린다', () => {
  let made = 0;
  for (const name of ['puff', 'flame', 'flak', 'muzzle', 'grain']) field[name] = () => { made++; };
  const sprites = { mesh: named('Battle sprites') }, salvo = { meshes: [named('Salvo flames'), named('Salvo models'), named('Salvo smoke')] }, rods = { meshes: [named('Rod cloud'), named('Rod beam')] }, later = [];
  const seen = sprites.mesh.layers.mask;
  clearSmoke({ salvo, rods }, sprites, { defer: run => later.push(run) });
  field.puff(); field.flame(); field.flak({}); field.muzzle();
  assert.equal(made, 0);
  field.grain();
  assert.equal(made, 1, '파편은 그대로 난다');
  assert.deepEqual([sprites.mesh, ...salvo.meshes, ...rods.meshes].filter(mesh => mesh.layers.mask).map(mesh => mesh.name), ['Salvo models'], '미사일 모형은 그대로 보인다');
  assert.equal(field.smokeless, true);
  for (const run of later) run();
  assert.equal(sprites.mesh.layers.mask, seen);
  assert.equal(field.smokeless, false);
});
