// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 게임이 조립한 32기종을 그대로 받아, 임포스터가 기종마다 그림을 갖는지와 켜고 끈 목록을 본다.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import * as T from 'three';
import { assets, fleet, game, mode, stockAll } from './battle-unit-stock.fixture.mjs';

const { camera, drawn, scene } = await import('./battle/scene.js'), { openLodActs } = await import('./cheat/gate/lod-acts.js');
const made = await stockAll(), list = Object.entries(fleet).flatMap(([kind, specs]) => specs.map(spec => ({ kind, spec })));
after(() => made.dispose());

test('32기종 모두 그림을 갖고, 멀리 있는 적과 잔해의 조각이 묶음 하나로 바뀌었다가 끄면 그대로 돌아온다', () => {
  const shots = new Map(), map = new T.Scene(), acts = new Set(), { field } = game;
  const renderer = { info: { render: {} }, shadowMap: { render() {} }, renderBufferDirect() {}, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, getClearColor: out => out, getClearAlpha: () => 0, setClearColor() {}, clear() {},
    render({ children }, lens) {
      for (const mesh of children) if (mesh.isMesh && [mesh.material].flat().every(({ name }) => name.startsWith('Fused') || name === '')) shots.set(mesh.geometry.uuid, (shots.get(mesh.geometry.uuid) ?? 0) + 1);
      assert.ok(lens.position.toArray().every(Number.isFinite));
    } };
  map.add(new T.DirectionalLight(), scene);
  const copies = list.map(({ kind, spec }, i) => {
    const unit = game.late.takeUnit(kind, spec), { root } = unit; root.visible = true; root.position.set(600 + i * 8, 0, 0); root.updateMatrixWorld(true);
    if (i % 2) { assets.applyScorchedWreckMaterials({ ...unit, kind: kind === 'jet' ? 'air' : kind }); assets.crushedWrecks.push({ root }); }
    return unit;
  });
  camera.position.set(0, 40, 0);
  globalThis.__battle = { field, units: { owner: made.owner, roll: made.roll } };
  const lods = openLodActs({ renderer, acts, root: () => map, count() {} });
  const frame = () => { field.clock += 2; globalThis.__battle.units.roll(900); drawn.begin(); const flat = scene.children, before = [...flat]; lods.frame(flat); const after = [...flat]; drawn.end(); return { before, after }; };
  try {
    for (let i = 0; i < 8; i++) frame();
    const plain = frame(); assert.equal(plain.after.length, plain.before.length);
    lods.ready(new Set(['wreckCard', 'foeCard'])); acts.add('wreckCard').add('foeCard'); lods.changed(); lods.told();
    const { before, after: cut } = frame(), cards = cut.filter(mesh => !before.includes(mesh)), { cards: told } = lods.told();
    assert.deepEqual(told, { enemies: 16, wrecks: 16, without: 0, escorts: 0 }, '모든 기종에 그림이 있다');
    assert.equal(cards.length, 2, '적과 잔해가 한 묶음씩이다');
    assert.deepEqual(cards.map(({ count }) => count), [24, 24], '지상 여덟은 몸체와 포탑, 공중 여덟은 몸체만이다');
    // 남는 것은 그림자, 체력 막대, 회전 날개의 흐린 판, 분사 불꽃(원뿔), 항법등뿐이다.
    const left = cut.filter(mesh => mesh.isMesh && !cards.includes(mesh) && !mesh.userData.shadowOnly && mesh.name !== 'Battle sprites' && mesh.name !== 'Navigation strobe');
    assert.deepEqual(left.filter(({ material }) => !material.isMeshBasicMaterial).map(({ geometry }) => geometry.type).filter(type => type !== 'ConeGeometry'), []);
    acts.clear(); lods.changed();
    const back = frame().after; assert.equal(back.length, plain.after.length); assert.ok(back.every((mesh, i) => mesh === plain.after[i]));
  } finally { lods.close(); assets.crushedWrecks.length = 0; delete globalThis.__battle; }
  assert.equal(copies.length, 32);
});
