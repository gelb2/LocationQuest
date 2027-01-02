// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { effects, lens, seed } from './battle.mjs';
import { ownerOf } from '../draw-rules/paint.mjs';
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
const every = { planes: ways.map(normal => ({ normal, constant: 1e9 })) };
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

test('신의 지팡이의 구름은 화면에 드는 덩이를 모두 보내고, 화면 밖과 흩어진 덩이는 보내지 않는다', () => {
  const rods = made.rods(), frustum = new T.Frustum(), planes = new T.Matrix4();
  let crossed = 0, spared = 0;
  for (const way of [1, 2, 3]) {
    seed(way * 91); rods.strike(12, -7);
    for (let time = 0; time < 11.4; time += .37) {
      rods.step(.37);
      const [each] = rods.live;
      if (!each?.mass.visible) continue;
      const { mass } = each, program = programOf(mass.material);
      for (const [from, aim] of [[[70, 20, -7], [30, 12, 60]], [[12, 9, 40], [45, 12, -20]], [[-60, 55, -80], [-20, 20, 0]], [[12, 260, 0], [60, 0, -7]]]) {
        const camera = lens(T, from, aim, 50);
        view.look(camera, 663); each.mass.material.uniforms.tall.value = 663;
        frustum.setFromProjectionMatrix(planes.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        const within = places => places.filter(([x, y, w]) => w > camera.near && Math.abs(x) < 1 && Math.abs(y) < 1).length;
        mass.intersectsFrustum(every);
        const all = placesOf(mass, camera, { program }), sent = mass.intersectsFrustum(frustum) ? mass.geometry.instanceCount : 0, own = sent ? placesOf(mass, camera, { program }) : [];
        assert.equal(within(own), within(all), `${time.toFixed(2)}초 ${from}: 화면에 드는 꼭짓점이 빠졌다`);
        assert.equal(own.length, sent * 8, '흩어진 덩이를 보냈다');
        // 보낸 덩이는 화면의 네 변 가운데 어느 것에서도 0.2m 넘게 벗어나지 않는다.
        for (let i = 0; i < sent; i++) for (const [axis, side] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
          const off = Math.max(...own.slice(i * 8, i * 8 + 8).map(place => (1 + side * place[axis]) * place[2] / camera.projectionMatrix.elements[axis * 5]));
          assert.ok(off > -.2, `${time.toFixed(2)}초 ${from}: ${off}m 밖의 덩이를 보냈다`);
        }
        if (sent && sent < all.length / 8) { crossed++; spared += all.length / 8 - sent; }
      }
    }
    rods.clear();
  }
  assert.ok(crossed > 40 && spared > 800, `${crossed} ${spared}`);
  view.rest();
});

test('신의 지팡이, 순항 미사일, 물보라의 경계는 셈한 꼭짓점을 모두 담는다', () => {
  const rods = made.rods();
  for (const way of [1, 2]) {
    seed(way * 77); rods.strike(12, -7);
    for (let time = 0; time < 11.4; time += .19) {
      rods.step(.19);
      for (const { mass, beam } of rods.live) for (const mesh of [mass, beam]) if (mesh.visible) for (const from of [[130, 60, -7], [12, 300, -7]]) if (mesh.intersectsFrustum(every)) for (const point of worldOf(mesh, lens(T, from, [12, 30, -7], 90), programOf(mesh.material))) assert.ok(holds(mesh, point), `${mesh.name} ${time.toFixed(2)}초 ${point.toArray()}`);
    }
    rods.clear();
  }
  const art = made.salvo(), programs = new Map(art.meshes.map(mesh => [mesh, programOf(mesh.material)]));
  for (let i = 0; i < 8; i++) { const end = new T.Vector3(50 - i * 4, 2, 6 - i * 3); art.place(i, -60 + i * 3, 4 + i, i * 2 - 8, end); art.burst(i, end); }
  art.show(true);
  // 줄기마다 고르므로 하나씩만 띄워 그 줄기의 네모가 자기 꼭짓점을 담는지 본다.
  const { origin } = art.body.geometry.attributes, births = Array.from({ length: origin.count }, (_, i) => origin.getW(i));
  for (const only of [0, 5, 7]) for (let age = .02; age < 5.2; age += .23) for (const mesh of art.meshes) {
    births.forEach((birth, i) => origin.setW(i, i === only || only > 4 && i === 8 + (only - 5) * 16 + 3 ? birth : 1e6));
    art.age.value = age;
    if (mesh !== art.body && !mesh.intersectsFrustum(every)) continue;
    for (const from of [[0, 30, 90], [0, 160, 0]]) for (const point of worldOf(mesh, lens(T, from, [0, 5, 0], 90), programs.get(mesh))) assert.ok(holds(mesh, point), `${mesh.name} ${age.toFixed(2)}초 ${point.toArray()}`);
  }
  // 앞선 줄기는 아직 날지 않은 줄기와 다 흩어진 줄기 없이, 보이는 것만 보낸다.
  births.forEach((birth, i) => origin.setW(i, birth));
  const sent = [.02, .5, .9, 1.6, 1.8, 4.5, 5.1, 5.6].map(age => { art.age.value = age; return [art.mesh, art.smoke].map(mesh => mesh.intersectsFrustum(every) ? mesh.geometry.instanceCount : 0); });
  assert.deepEqual(sent, [[1, 0], [5, 5], [8, 8], [2 + 16, 8], [48, 8], [0, 7], [0, 1], [0, 0]]);
  // 자리를 옮기면 경계도 따라간다.
  art.age.value = 1.4;
  art.move(3, new T.Vector3(400, 2, 0));
  // 연기는 과녁이 아니라 노즐이 지난 자리(5m 앞)까지만 있으므로, 옮긴 줄기의 꼭짓점으로 본다.
  assert.ok(art.smoke.intersectsFrustum(every));
  const moved = worldOf(art.smoke, lens(T, [200, 60, 300], [200, 5, 0], 90), programs.get(art.smoke)).filter(({ x }) => x > 380);
  assert.ok(moved.length);
  for (const point of moved) assert.ok(holds(art.smoke, point), `${point.toArray()}`);

  const drawn = [], ford = made.fordEffects(group => drawn.push(group)), car = { root: new T.Object3D(), chassis: new T.Object3D(), ford: { phase: 1, surface: 0, wet: true }, share: 1, speed: () => 6, live: () => true };
  ford.join(car); ford.light({ sky: { gradient: ['#fff', '#fff', '#fff'] }, sun: { intensity: 5 } });
  for (let i = 0; i < 90; i++) { field.clock += .05; car.root.position.x += .3; ford.draw(field.clock * 1000); }
  assert.deepEqual(drawn, ford.groups); assert.equal(drawn.length, 2, '차 한 대의 둘레의 물과 지나온 자국');
  const shown = []; for (const group of drawn) { group.updateMatrixWorld(true); group.traverseVisible(mesh => { if (mesh.isMesh) shown.push(mesh); }); }
  assert.ok(shown.length >= 3);
  for (const mesh of shown) for (const from of [[30, 12, 0], [27, 40, 1]]) for (const point of worldOf(mesh, lens(T, from, [20, 0, 0], 90), programOf(mesh.material))) assert.ok(holds(mesh, point), `물 ${mesh.renderOrder} ${point.toArray()}`);
});

test('비스듬한 연기 줄기는 네모의 모서리만 화면에 걸치면 보내지 않고, 끝이나 가운데가 들면 보낸다', () => {
  const art = made.salvo(), { origin } = art.body.geometry.attributes, program = programOf(art.smoke.material), frustum = new T.Frustum(), planes = new T.Matrix4();
  for (let i = 0; i < origin.count; i++) origin.setW(i, 1e6);
  art.place(0, -150, 90, -150, new T.Vector3(150, 2, 150));
  const corners = [[[110, 30, -110], [150, 30, -150]], [[150, 30, 0], [150, 30, -150]]], seen = [[[0, 40, -120], [0, 50, 0]], [[150, 20, 260], [150, 5, 150]], [[-150, 90, -260], [-150, 90, -150]]], around = Array.from({ length: 24 }, (_, i) => [[60, 30, -40], [60 + 90 * Math.cos(i * Math.PI / 12), 30, -40 + 90 * Math.sin(i * Math.PI / 12)]]);
  for (const age of [.5, 1.2, 2.4, 3.6]) {
    art.age.value = age;
    const ask = ([from, aim]) => {
      const camera = lens(T, from, aim);
      view.look(camera, 663);
      frustum.setFromProjectionMatrix(planes.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      assert.ok(view.holds(frustum));
      art.smoke.intersectsFrustum(every);
      const points = worldOf(art.smoke, camera, program), off = Math.max(...frustum.planes.map(plane => Math.min(...points.map(point => -plane.distanceToPoint(point))))), sent = art.smoke.intersectsFrustum(frustum);
      assert.equal(art.smoke.geometry.instanceCount, sent ? 1 : 0);
      if (off <= 0) assert.ok(sent, `${age}초 ${from} ${aim}: 화면에 드는 줄기를 뺐다`);
      return { sent, off, box: frustum.intersectsBox(new T.Box3().setFromPoints(points)) };
    };
    for (const each of around) ask(each);
    if (age < 1) continue;
    for (const each of corners) { const { sent, off, box } = ask(each); assert.deepEqual([sent, off > 20, box], [false, true, true], `${age}초 ${each}`); }
    for (const each of seen) assert.equal(ask(each).sent, true, `${age}초 ${each}`);
  }
  // 건물에 가린 줄기는 화면에 들어도 보내지 않고, 준비 그림에서는 화면 밖이어도 모두 보낸다.
  globalThis.lqCover = () => true;
  assert.equal(art.smoke.intersectsFrustum(frustum), false);
  view.rehearse(true);
  try { assert.ok(art.smoke.intersectsFrustum(frustum)); assert.equal(art.smoke.geometry.instanceCount, 8); } finally { view.rehearse(false); }
});

test('건물에 막힌 살보 줄기는 불꽃과 연기가 막힌 자리에서 끝난다', () => {
  const art = made.salvo(), programs = [art.mesh, art.smoke].map(mesh => programOf(mesh.material));
  art.place(0, 150, 222, 0, new T.Vector3(0, 2, 0));
  art.show(true);
  const camera = lens(T, [60, 120, 420], [60, 100, 0], 90);
  view.look(camera, 663);
  const points = (mesh, program, age) => {
    art.age.value = age;
    mesh.intersectsFrustum(every);
    return mesh.geometry.instanceCount ? worldOf(mesh, camera, program) : [];
  };
  const west = list => Math.min(...list.map(point => point.x));
  // 끝까지 가는 줄기는 불꽃과 연기가 길의 절반(x=75)을 넘는다.
  assert.ok(west(points(art.mesh, programs[0], .8)) < 50);
  assert.ok(west(points(art.smoke, programs[1], .9)) < 50);
  art.stop(0, .5);
  // 자리를 받지 않은 불꽃 줄도 보내지므로, 시작점이 x=150 인 첫 줄기만 센다.
  const sent = age => {
    art.age.value = age;
    art.mesh.intersectsFrustum(every);
    const births = art.mesh.geometry.getAttribute('origin');
    return Array.from({ length: art.mesh.geometry.instanceCount }, (_, row) => births.getX(row)).filter(x => x === 150).length;
  };
  assert.equal(sent(.3), 1);
  assert.equal(sent(.6), 0);
  for (const age of [.6, .9, 1.4]) {
    const smoke = points(art.smoke, programs[1], age);
    assert.ok(smoke.length > 0 && west(smoke) > 65, `${age}초 ${west(smoke)}`);
  }
});

test('한 총구에서 난 불길은 줄마다 주인이 다르고, 건카메라의 같은 줄은 주인이 같다', () => {
  field.flame(0, 1, 0, up, 6, 2, 2, tone); field.flame(0, 1, 0, up, 6, 2, 2, tone); field.flame(0, 1, 0, up, 6.1, 2, 2, tone);
  made.look(lens(T, [0, 10, 60], [0, 5, 0]), 663);
  assert.equal(flames.mesh.geometry.instanceCount, 3);
  const [first, twin, other] = [0, 1, 2].map(row => ownerOf(flames.mesh.geometry, row)), shared = ownerOf(flames.sight.geometry, 0);
  assert.equal(first.key, twin.key, '씨앗만 다른 두 줄은 한 덩이로 보아 겹치면 잡는다');
  assert.notEqual(first.key, other.key);
  assert.deepEqual([shared.rows === first.rows, shared.key], [true, first.key]);
  assert.equal(ownerOf(new T.BufferGeometry(), 0), undefined);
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

test('한 폭발에서 먼저 사라진 줄이 4분의 1을 넘으면 남은 줄만 차례대로 보낸다', () => {
  dust.update(field.clock); seed(3);
  const camera = lens(T, [0, 5, 60], [0, 5, 0]), born = field.clock, sent = age => { made.look(camera, 663, born + age); return dust.mesh.geometry.instanceCount; };
  const lives = [.4, 3, .4, .5, 3.1, .4, 3.2]; lives.forEach((life, i) => field.puff(i, 1, 0, 1, 0, 0, 2, 3, life, .6));
  const rows = sent(0), each = rows / lives.length, from = dust.mesh.geometry.attributes.from.data.array, stood = count => Array.from({ length: count }, (_, i) => from[i * 16]);
  assert.equal(each, 1);
  const whole = stood(rows);
  assert.equal(sent(.45), 4);
  assert.deepEqual(stood(4), [whole[1], whole[3], whole[4], whole[6]]);
  assert.equal(sent(.55), 4, '넘기 전에는 다시 모으지 않는다');
  assert.equal(sent(3.15), 1);
  assert.equal(sent(3.3), 0);
});

test('아직 태어나지 않은 줄은 보내지 않고, 태어나는 장부터 있던 차례대로 보낸다', () => {
  dust.update(field.clock); seed(4);
  const camera = lens(T, [0, 5, 60], [0, 5, 0]), born = field.clock, sent = age => { made.look(camera, 663, born + age); return flames.mesh.visible ? flames.mesh.geometry.instanceCount : 0; };
  for (const delay of [0, .3, 0, .6]) field.flame(0, 1, 0, up, 6, 2, 3, { ...tone, delay });
  const from = flames.mesh.geometry.attributes.from.data.array, births = count => Array.from({ length: count }, (_, i) => +(from[i * 16 + 3] - born).toFixed(2) + 0); // 줄의 시각은 소수가 짧아 -0 이 나올 수 있다.
  assert.equal(sent(.1), 2); assert.deepEqual(births(2), [0, 0]);
  assert.equal(sent(.31), 3); assert.deepEqual(births(3), [0, .3, 0]);
  assert.equal(sent(.61), 4); assert.deepEqual(births(4), [0, .3, 0, .6]);
  assert.equal(sent(4), 0);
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
  // 여러 곳에 흩어진 그림 수백 장도 자기 칸만으로 고른다.
  globalThis.lqCover = undefined;
  const many = Array.from({ length: 600 }, (_, i) => { const sprite = sprites.create(), near = i % 10 === 0; sprites.add(sprite, false); sprites.start(sprite, null, 0x887766, .6, false); sprite.position.set(near ? i % 8 - 4 : (i % 2 ? 1 : -1) * (300 + i * 7 % 900), 2, near ? 0 : -(i * 13 % 700)); return sprite; });
  const narrow = lens(T, [0, 5, 60], [0, 5, 0], 20);
  made.look(narrow, 663);
  assert.equal(sprites.mesh.geometry.instanceCount, 60);
  for (const sprite of many) sprites.remove(sprite);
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
  // 단계의 잣대는 다 자랐을 때 그리는 네모의 긴 쪽이다. 짧고 굵은 불길은 폭의 3.12배로 그린다. 663화소 그림의 한가운데 64화소만 그린다.
  const program = programOf(flames.mesh.material), long = Math.max(5, 2.2 * 3.12), side = 64, fov = 2 * Math.atan(Math.tan(22 * Math.PI / 180) * side / 663) * 180 / Math.PI;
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
  // 구운 그림은 잡음을 멀리서 읽은 그림보다 가까이서 본 그림의 빛에 가깝다.
  for (const [a, b, name, most] of [[near, once, 48, .05], [near, plain, 16, .05], [edge, plain, 16, .15]]) for (let k = 0; k < 4; k++) assert.ok(Math.abs(b.light[k] / a.light[k] - 1) < most, `${name}화소 ${k}: ${a.light[k]} → ${b.light[k]}`);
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
