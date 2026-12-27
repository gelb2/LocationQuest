// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해) · [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { assets, fleet, game, mode, stockAll } from './battle-unit-stock.fixture.mjs';
import { castLayer, castManyLayer, stillLayer, stillManyLayer } from './shared/unit-layers.js';

const { drawn, sprites } = await import('./battle/scene.js'), { openWreckRest } = await import('./cheat/gate/wreck-rest.js');
const { knockOut } = await mode('enemies/wrecks.js'), { stepWrecks } = await mode('effects/falling-wrecks.js'), { dropDebris } = await mode('effects/collapse.js');
const picked = ['heavy', 'light', 'air', 'jet'].map(kind => ({ kind, spec: fleet[kind][0] })), made = await stockAll({ list: picked });
const effects = game.prepareBattleEffects(sprites);
after(() => { effects(); made.dispose(); });

/** 그림자 사본과 같은 규칙으로 층을 옮기고, 부른 것을 적는다. */
function ledger() {
  const log = [], swap = (mesh, still) => { const many = mesh.isInstancedMesh; mesh.layers[still ? 'disable' : 'enable'](many ? castManyLayer : castLayer); mesh.layers[still ? 'enable' : 'disable'](many ? stillManyLayer : stillLayer); };
  return { log, rest(mesh) { log.push(['rest', mesh]); swap(mesh, true); }, stir(mesh) { log.push(['stir', mesh]); swap(mesh, false); } };
}
const moving = mesh => mesh.layers.isEnabled(castLayer) || mesh.layers.isEnabled(castManyLayer), dt = 1 / 60;
/** 게임의 격파와 같은 차례로 잔해를 만든다. */
function kill({ kind, spec }, x) {
  const { root, turretGrp, hpGroup, mainRotor, upperRotor } = game.late.takeUnit(kind, spec), air = kind === 'air' || kind === 'jet', enemy = { root, turretGrp, hpGroup, mainRotor, upperRotor, kind: air ? 'air' : kind, isJet: kind === 'jet', radius: 3 };
  root.visible = true; root.position.set(x, air ? 14 : 0, 0);
  root.updateMatrixWorld(true);
  assets.applyScorchedWreckMaterials(enemy);
  assets.detachAndFlingTurret(enemy, undefined, 1.15);
  const wreck = air ? knockOut(enemy, 0, .45, 8.5, 2.2, true) : knockOut(enemy, 0, .65, 8, 2.2), casts = [];
  if (air) wreck.angVel.set(.4, 2, 3);
  root.traverse(mesh => { if (mesh.isMesh && moving(mesh)) casts.push(mesh); });
  return { kind, wreck, root, casts, turretGrp };
}
function frame(rest) { stepWrecks(dt); dropDebris(dt); made.roll(900); drawn.begin(); const still = rest.step(); drawn.end(); return still; }

/** 튀어 오르는 포탑과 떨어지는 기체는 난수를 쓴다. 시험마다 같은 차례로 준다. */
function seeded(t, seed) { t.mock.method(Math, 'random', () => (seed = seed * 48271 % 2147483647) / 2147483647); }

test('멈춘 잔해의 그림자는 한 번만 얹고, 가라앉기 1초 전에 모두 되돌린다', t => {
  seeded(t, 7919);
  const shadows = ledger(), rest = openWreckRest(shadows), wrecks = picked.map((each, i) => kill(each, i * 30)), told = {};
  const parts = wrecks.reduce((sum, { casts }) => sum + casts.length, 0);
  let still = 0, drawnEach = 0, frames = 0, most = 0;
  for (; assets.crushedWrecks.length && frames < 1500; frames++) {
    const at = new Map(wrecks.flatMap(({ casts }) => casts).map(mesh => [mesh, mesh.matrixWorld.elements.slice()]));
    still = frame(rest);
    most = Math.max(most, still);
    for (const { kind, wreck, root, casts } of wrecks) for (const mesh of casts) {
      if (wreck.root !== root) continue;
      if (moving(mesh)) drawnEach++;
      else {
        // 사본에 얹은 동안에는 조금도 움직이지 않는다.
        assert.ok(mesh.matrixWorld.elements.every((value, i) => Math.abs(value - at.get(mesh)[i]) < 1e-3), kind);
        assert.ok(wreck.age < wreck.holdDur - 1, `${kind} ${wreck.age}`);
        told[kind] = (told[kind] ?? 0) + 1;
      }
    }
  }
  frame(rest);
  assert.equal(most, parts, '모든 그림자가 한 번은 쉰다');
  for (const { casts } of wrecks) for (const mesh of casts) {
    assert.ok(moving(mesh), '거둔 뒤에는 움직이는 그림자로 되돌아온다');
    assert.deepEqual(shadows.log.filter(([, which]) => which === mesh).map(([name]) => name), ['rest', 'stir']);
  }
  const share = Object.fromEntries(wrecks.map(({ kind, casts }) => [kind, told[kind] / casts.length / 60]));
  for (const [kind, seconds] of Object.entries(share)) assert.ok(seconds > 4, `${kind} 는 ${seconds}초 쉰다`);
  assert.ok(drawnEach < frames * parts * .65);
});

test('밀려나거나, 포탑을 거두거나, 스위치를 끄면 움직이는 그림자로 되돌린다', t => {
  seeded(t, 104729);
  const shadows = ledger(), rest = openWreckRest(shadows), { root, casts, turretGrp, wreck } = kill(picked[0], 0);
  for (let i = 0; i < 240; i++) frame(rest);
  assert.ok(casts.every(mesh => !moving(mesh)));
  root.position.x += .4;
  frame(rest);
  const hull = mesh => { for (let at = mesh; at !== root; at = at.parent) if (at === turretGrp) return false; return true; };
  for (const mesh of casts) assert.equal(moving(mesh), hull(mesh), '날아간 포탑은 차체를 따라가지 않는다');
  for (let i = 0; i < 20; i++) frame(rest);
  assert.ok(casts.every(mesh => !moving(mesh)));
  turretGrp.visible = false;
  frame(rest);
  for (const mesh of casts) assert.equal(moving(mesh), !hull(mesh));
  rest.close();
  assert.ok(casts.every(moving));
  for (let i = 0; i < 20; i++) frame(rest);
  assert.ok(casts.filter(hull).every(mesh => !moving(mesh)), '다시 켜면 다시 쉰다');
  while (wreck.root) stepWrecks(.5);
  frame(rest);
  assert.ok(casts.every(moving));
});
