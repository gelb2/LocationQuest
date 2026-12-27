// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { effects, lens, seed } from './battle.mjs';
import { canvasOf, placesOf, programOf } from './draw.mjs';

const made = await effects(), { T, field, view, dust, flames, flak, sprites } = made, sides = [[90, 25, 0], [0, 20, 90], [0, 140, 0], [-60, 60, 60]];
const up = new T.Vector3(0, 1, 0), tone = { heat: 1, soot: [.075, .064, .056], drop: 5, delay: 0 };
afterEach(() => { field.clock += 100; globalThis.lqCover = undefined; made.look(lens(T, [0, 0, 9e3]), 663); view.rest(); });

/** 셰이더가 움직인 꼭짓점의 세계 좌표. 화면 자리와 거리에서 되돌린다. */
function worldOf(mesh, camera, program) {
  const { elements: p } = camera.projectionMatrix;
  return placesOf(mesh, camera, { program }).map(([x, y, w]) => new T.Vector3(x * w / p[0], y * w / p[5], -w).applyMatrix4(camera.matrixWorld));
}
/** 점을 지나는 여섯 면 모두에서 메시가 보인다고 답하면, 감싸는 네모가 그 점을 담는다. */
const ways = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(way => new T.Vector3(...way));
const holds = (mesh, point) => mesh.intersectsFrustum({ planes: ways.map(normal => ({ normal, constant: .02 - normal.dot(point) })) });

test('폭발의 경계는 다 커지고 다 솟은 뒤의 꼭짓점까지 담는다', () => {
  const programs = new Map([dust, flames, flak].map(({ mesh }) => [mesh, programOf(mesh.material)]));
  for (let round = 0; round < 6; round++) {
    const born = field.clock;
    dust.update(born); seed(round * 991 + 7);
    field.puff(0, 1, 0, 14, 6, -9, 3, 14, 3, .6); field.puff(2, 1, 0, 2, 9, 0, .3, .1, 1.4, 1, .5, true); field.puff(0, 1, 2, 9, 1, 9, 4, 12, 4, .4, .5, false, .2, 1.2);
    field.flame(0, 1, 0, up, 9, 2.4, 1.1, tone); field.flame(1, 0, 0, new T.Vector3(1, .3, .2).normalize(), 14, 3, .9, { ...tone, drop: 7 });
    field.flak({ x: 0, y: 30, z: 0 });
    for (const age of [0, .05, .3, .8, 1.6, 2.6, 3.9]) for (const from of sides) {
      const camera = lens(T, from.map((value, k) => k === 1 ? value + 15 : value), [0, 15, 0], 90);
      made.look(camera, 663, born + age);
      for (const { mesh } of [dust, flames, flak]) {
        if (!mesh.visible) continue;
        const { center, radius } = mesh.boundingSphere;
        for (const point of worldOf(mesh, camera, programs.get(mesh))) assert.ok(point.distanceTo(center) <= radius + .02, `${mesh.name} ${age}초 ${point.distanceTo(center) - radius}m 벗어남`);
      }
    }
    field.clock = born + 50;
  }
});

test('신의 지팡이, 순항 미사일, 물보라의 경계는 셈한 꼭짓점을 모두 담는다', () => {
  const rods = made.rods();
  for (const way of [1, 2]) {
    seed(way * 77); rods.strike(12, -7);
    for (let time = 0; time < 11.4; time += .19) {
      rods.step(.19);
      for (const { mass, beam } of rods.live) for (const mesh of [mass, beam]) if (mesh.visible) for (const from of [[130, 60, -7], [12, 300, -7]]) for (const point of worldOf(mesh, lens(T, from, [12, 30, -7], 90), programOf(mesh.material))) assert.ok(holds(mesh, point), `${mesh.name} ${time.toFixed(2)}초 ${point.toArray()}`);
    }
    rods.clear();
  }
  const art = made.salvo(), programs = new Map(art.meshes.map(mesh => [mesh, programOf(mesh.material)]));
  for (let i = 0; i < 8; i++) { const end = new T.Vector3(50 - i * 4, 2, 6 - i * 3); art.place(i, -60 + i * 3, 4 + i, i * 2 - 8, end); art.burst(i, end); }
  art.show(true);
  for (let age = .02; age < 5.2; age += .23) for (const mesh of art.meshes) {
    art.age.value = age;
    for (const from of [[0, 30, 90], [0, 160, 0]]) for (const point of worldOf(mesh, lens(T, from, [0, 5, 0], 90), programs.get(mesh))) assert.ok(holds(mesh, point), `${mesh.name} ${age.toFixed(2)}초 ${point.toArray()}`);
  }
  // 자리를 옮기면 경계도 따라간다.
  art.move(3, new T.Vector3(400, 2, 0));
  assert.ok(holds(art.smoke, new T.Vector3(400, 2, 0)));

  const ford = made.fordEffects(), car = { root: new T.Object3D(), chassis: new T.Object3D(), ford: { phase: 1, surface: 0, wet: true }, share: 1, speed: () => 6, live: () => true };
  ford.join(car); ford.light({ sky: { gradient: ['#fff', '#fff', '#fff'] }, sun: { intensity: 5 } });
  for (let i = 0; i < 90; i++) { field.clock += .05; car.root.position.x += .3; ford.draw(field.clock * 1000); }
  ford.mesh.updateMatrixWorld(true);
  const shown = []; ford.mesh.traverseVisible(mesh => { if (mesh.isMesh) shown.push(mesh); });
  assert.ok(shown.length >= 3);
  for (const mesh of shown) for (const from of [[30, 12, 0], [27, 40, 1]]) for (const point of worldOf(mesh, lens(T, from, [20, 0, 0], 90), programOf(mesh.material))) assert.ok(holds(mesh, point), `물 ${mesh.renderOrder} ${point.toArray()}`);
});

test('화면 밖, 건물 뒤, 800m 밖의 폭발은 한 줄도 보내지 않고, 돌아보면 같은 줄이 다시 선다', () => {
  const burst = x => { for (let i = 0; i < 4; i++) field.puff(x + i, 1, 0, 1, 2, 0, 2, 5, 3, .6); field.flak({ x, y: 9, z: 0 }); field.flame(x, 1, 0, up, 6, 2, 2, tone); };
  dust.update(field.clock); seed(); burst(-30); burst(30);
  const both = lens(T, [0, 10, 120], [0, 5, 0]), left = lens(T, [0, 10, 60], [-60, 5, 0], 30), back = lens(T, [0, 10, 120], [0, 5, 400]), far = lens(T, [0, 10, 900]);
  const sent = camera => { made.look(camera, 663, field.clock); return [dust, flames, flak].map(({ mesh }) => mesh.visible ? mesh.geometry.instanceCount : 0); };
  const whole = sent(both), rows = [...dust.mesh.geometry.attributes.from.data.array.slice(0, whole[0] * 16)];
  assert.deepEqual(sent(left), whole.map(count => count / 2));
  assert.deepEqual(sent(back), [0, 0, 0]);
  assert.deepEqual(sent(far), [0, 0, 0]);
  const asked = [];
  globalThis.lqCover = box => { asked.push(box[6]); return box[0] > 0 && box[3] > 0; };
  assert.deepEqual(sent(both), whole.map(count => count / 2));
  assert.ok(asked.length && asked.every(speed => speed >= 0) && asked.some(speed => speed > 0), '가장 빠른 조각의 빠르기를 함께 묻는다');
  globalThis.lqCover = undefined;
  assert.deepEqual(sent(both), whole);
  assert.deepEqual([...dust.mesh.geometry.attributes.from.data.array.slice(0, whole[0] * 16)], rows, '차례와 값이 그대로다');
  // 건카메라는 본 화면 밖의 불길도 그린다.
  sent(back);
  assert.equal(flames.mesh.visible, false);
  assert.deepEqual([flames.sight.visible, flames.sight.geometry.instanceCount], [true, whole[1]]);
});

test('그림판의 그림은 보이는 것만 앞에 모으고 건카메라는 모두 그린다', () => {
  const held = [[-3, 0], [3, 0], [0, 400], [2, 420]].map(([x, z], i) => { const sprite = sprites.create(); sprites.add(sprite, false); sprites.start(sprite, null, 0x887766, .6, i % 2 === 1); sprite.position.set(x, 2, z); sprite.scale.setScalar(3); return sprite; });
  const front = lens(T, [0, 5, 60], [0, 5, 0]);
  made.look(front, 663);
  assert.deepEqual([sprites.mesh.geometry.instanceCount, sprites.sight.geometry.instanceCount], [2, 2], '카메라 뒤의 그림은 건카메라에도 없다');
  globalThis.lqCover = () => true;
  made.look(front, 663);
  assert.deepEqual([sprites.mesh.visible, sprites.sight.geometry.instanceCount], [false, 2]);
  for (const sprite of held) sprites.remove(sprite);
});

test('날아가는 묶음은 본 화면에 보이는 줄만 그리고 그림자는 모두 그린다', () => {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 6), sent = made.movingRows(mesh, 800, 40), camera = lens(T, [0, 0, 60]), frustum = new T.Frustum();
  const planesOf = each => frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(each.projectionMatrix, each.matrixWorldInverse));
  [[200, 0], [0, 0], [0, 300], [4, 0], [-300, 0], [-4, 0]].forEach(([x, z], i) => mesh.setMatrixAt(i, new T.Matrix4().setPosition(x, 0, z)));
  sent(6); view.look(camera, 663);
  const drawn = each => { if (!mesh.intersectsFrustum(planesOf(each))) return 0; mesh.onBeforeRender(null, null, each); return mesh.count; };
  const sun = new T.OrthographicCamera(-900, 900, 900, -900, 1, 2000); sun.position.y = 900; sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
  assert.equal(mesh.intersectsFrustum(planesOf(camera)), true);
  assert.equal(drawn(sun), 6, '본 화면을 고른 뒤에 그리는 그림자');
  mesh.onBeforeRender(null, null, camera);
  assert.equal(mesh.count, 3);
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12]).sort((a, b) => a - b), [-300, -4, 0, 0, 4, 200], '줄은 하나도 사라지지 않는다');
  assert.deepEqual(Array.from({ length: 3 }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12]).sort((a, b) => a - b), [-4, 0, 4]);
  globalThis.lqCover = () => true;
  assert.equal(drawn(camera), 0);
  assert.equal(drawn(sun), 6);
});

test('48화소와 16화소의 경계 앞뒤에서 불길의 빛과 덮는 넓이가 이어진다', () => {
  dust.update(field.clock); seed(5);
  const many = 24, apart = 30;
  for (let i = 0; i < many; i++) field.flame(i * apart, 0, 0, up, 5, 2.2, 1, tone);
  field.clock += .14;
  // 단계의 잣대는 다 자란 폭의 2.4배와 길이 가운데 긴 쪽이다. 663화소 그림의 한가운데 64화소만 그린다.
  const program = programOf(flames.mesh.material), long = Math.max(5, 2.2 * 2.4), side = 64, fov = 2 * Math.atan(Math.tan(22 * Math.PI / 180) * side / 663) * 180 / Math.PI;
  function seen(pixels) {
    const away = long * side / 2 / Math.tan(fov * Math.PI / 360) / pixels, light = [0, 0, 0, 0];
    let reads = 0, started = 0;
    for (let i = 0; i < many; i++) {
      const camera = lens(T, [i * apart, 2, away], [i * apart, 2, 0], fov), canvas = canvasOf(side, side);
      made.look(camera, side);
      const counts = canvas.draw(flames.mesh, camera, { program });
      reads += counts.reads; started += counts.started;
      canvas.mean().forEach((value, k) => { light[k] += value * away * away / many; });
    }
    return { light, per: reads / started };
  }
  const [near, once, edge, plain] = [56, 47, 18.6, 15.5].map(seen);
  assert.deepEqual([near.per, once.per, plain.per], [2, 1, 1]);
  for (const [a, b, name] of [[near, once, 48], [edge, plain, 16]]) for (let k = 0; k < 4; k++) assert.ok(Math.abs(b.light[k] / a.light[k] - 1) < .12, `${name}화소 ${k}: ${a.light[k]} → ${b.light[k]}`);
});

test('돌 조각은 면마다 늘리지 않은 모형의 법선을 든다', () => {
  // 꼭짓점을 함께 쓰면 그림자를 읽는 자리가 달라져 옛 그림과 어긋난다.
  const { geometry, material } = dust.grit, { position, normal } = geometry.attributes, [a, b, c, way, face] = Array.from({ length: 5 }, () => new T.Vector3());
  assert.deepEqual([position.count, normal.count, geometry.index, material.flatShading], [36, 36, null, false]);
  for (let i = 0; i < 36; i += 3) {
    a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1); c.fromBufferAttribute(position, i + 2);
    face.subVectors(b, a).cross(way.subVectors(c, a)).normalize();
    for (let k = 0; k < 3; k++) assert.ok(way.fromBufferAttribute(normal, i + k).dot(face) > .999999);
  }
});
