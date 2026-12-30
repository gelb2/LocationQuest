// 정본: [정밀공습](../../design/BATTLE-CANON.md#정밀공습)
import './battle/flight-profile.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import './battle-unit-stock.fixture.mjs';

const { openPrecisionDraw } = await import('./battle/precision-draw.js');
const { makePrecision } = await import('./battle/precision-strike.js');
const { jetPose, jetPath } = await import('../../game-mode/src/enemies/jet-path.js');
const { view } = await import('./render/effect-view.js');
const { behind, orbit } = await import('./battle/camera-motion.js');
const { drawBuildingCover } = await import('./shared/building-cover.js');
const nothing = () => {};

function setup(t, w, h, distance = 34, pitch = .36) {
  const camera = new T.PerspectiveCamera(44, w / h, .5, 9500);
  const tank = new T.Vector3(), aim = new T.Vector3(2.2, 3.2, .2);
  const field = {
    ready: true, land: () => 0, skyline: () => 82, near: () => [], march: () => Infinity,
    puff: nothing, spit: nothing, grain: nothing, flame: nothing,
  };
  const fired = [], effects = [];
  const sound = { near: nothing, guns: nothing, rocket: p => fired.push(p.clone()), exit: nothing };
  field.flame = (x,y,z,way,long,width,time) => { if (time === .2) effects.push(new T.Vector3(x,y,z)); };
  let clock = 0;
  const draw = openPrecisionDraw({ clock: () => clock });
  const strike = makePrecision({ tank, field, craft: draw.craft, enemies: [], sound, impact: nothing });
  const aimAt = (yaw = behind(0)) => {
    orbit(camera.position, aim, yaw, pitch, distance, field.land);
    camera.lookAt(aim); view.look(camera, h);
  };
  aimAt();
  const cards = { put: nothing };
  const step = dt => { strike.step(dt); clock += dt; draw.arrange(cards, camera); };
  t.after(() => { strike.dispose(); draw.dispose(); drawBuildingCover(camera, [], 0); view.rest(); });
  return { camera, tank, field, strike, draw, aimAt, step, fired, effects };
}

for (const [name, width, height, fps] of [['맥',1920,1080,60], ['태블릿',1366,1024,40], ['휴대폰',1440,663,40]]) {
  test(name + ' 기본 시점에서 실제 AS-03이 급강하하고 기울어지며 끊기지 않고 지나간다', t => {
    const { camera, strike, draw, step, fired, effects } = setup(t, width, height);
    const eye = camera.matrixWorld.clone();
    assert.ok(strike.run({ x: 0, z: 28 }));
    const [{root, model, pass}] = draw.crafts, body = root.getObjectByName('AS-03 body');
    assert.ok(pass.scale > 0 && pass.scale < 1);
    let shown = 0, gaps = 0, off = false, from = Infinity, to = -Infinity;
    for (let i=1; i<=fps*7; i++) {
      step(1/fps);
      if (!root.visible || root.unseen || !body.visible) { if (shown) off = true; continue; }
      const at = model.frame.getWorldPosition(new T.Vector3()).project(camera);
      if (Math.abs(at.x) > .95 || Math.abs(at.y) > .95 || Math.abs(at.z) > 1) continue;
      if (off) gaps++;
      const p = jetPath.start + jetPath.speed*i/fps, pose = jetPose(p,90,-1,{});
      const angles = new T.Euler().setFromQuaternion(body.getWorldQuaternion(new T.Quaternion()), 'YXZ');
      assert.ok(Math.abs(angles.x-pose.pitch)<1e-6 && Math.abs(angles.z-pose.bank)<1e-6);
      // 실제 동체의 모든 정점을 화면에 투영해 잘림과 크기를 본다.
      if (Math.abs(at.x)<.55 && at.y<.75) {
        const point = new T.Vector3(), box = new T.Box2(), vertices = body.geometry.attributes.position;
        for (let k=0;k<vertices.count;k++) box.expandByPoint(point.fromBufferAttribute(vertices,k).applyMatrix4(body.matrixWorld).project(camera));
        assert.ok(box.min.x > -1 && box.max.x < 1 && box.min.y > -1 && box.max.y < 1);
        const size = Math.max((box.max.x-box.min.x)*width/height, box.max.y-box.min.y)/2;
        assert.ok(size>.09 && size<.43, String(size));
      }
      from=Math.min(from,at.x); to=Math.max(to,at.x); shown++;
    }
    assert.ok(shown>=fps && to-from>1, JSON.stringify({shown,from,to}));
    assert.equal(gaps,0);
    assert.equal(root.visible,false);
    assert.deepEqual(camera.matrixWorld,eye);
    assert.equal(fired.length,8);
    for (const [i,p] of fired.entries()) {
      assert.ok(p.y>80);
      assert.ok(pass.project(p.clone()).distanceTo(effects[i])<1e-6);
    }
  });
}

test('발동 뒤 회전해도 경로가 고정되고, 뒤쪽과 벽 너머에서는 기체를 보내지 않는다', t => {
  const {camera, strike, draw, step} = setup(t,1440,844);
  strike.run({x:0,z:28}); step(3.4);
  const [{root,model}] = draw.crafts;
  assert.equal(root.unseen,false);
  const before=model.frame.matrixWorld.clone(), target=model.frame.getWorldPosition(new T.Vector3());
  camera.lookAt(camera.position.clone().multiplyScalar(2).sub(target));
  view.look(camera,844); step(0);
  assert.equal(root.unseen,true);
  camera.lookAt(target); view.look(camera,844);
  const wall = new Float64Array([0,-100,-25,100,-25,-80,160]);
  drawBuildingCover(camera,wall,wall.length);
  step(0);
  assert.ok(root.unseen);
  drawBuildingCover(camera,[],0); step(0);
  assert.equal(root.unseen,false);
  assert.deepEqual(model.frame.matrixWorld,before);
});

test('먼 구도에서 이미 보이면 원래 경로를 쓰고 다시 열 때 앞 구도와 막힌 경로를 버린다', t => {
  const {strike,draw,field,step} = setup(t,1920,1080,185,.95);
  assert.ok(strike.run({x:0,z:28})); step(2.42);
  const [{pass,root}] = draw.crafts;
  assert.equal(pass.scale,1); assert.equal(root.unseen,false);
  strike.clear();
  field.skyline = () => 400;
  field.march = () => 1;
  assert.ok(strike.run({x:0,z:28})); step(3.4);
  assert.equal(draw.crafts.find(c=>c.root.visible).pass.scale,1);
});
