// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 장면 검사의 판정. 작은 장면에 어긋난 것을 하나씩 넣고 그때마다 잡는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BoxGeometry, BufferGeometry, DataTexture, Float32BufferAttribute, GreaterDepth, Group, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Points, RepeatWrapping, Scene, ShaderMaterial, Sphere, SphereGeometry, Vector3 } from 'three';
import { coveredByBuildings, drawBuildingCover } from '../../game-map/src/shared/building-cover.js';
import { drawRules, hold } from '../../game-map/src/shared/draw-rules.js';
import { rowList } from '../../game-map/src/render/effect-rows.js';
import { ownerOf } from './paint.mjs';
import { noteBoxes } from './box-notes.mjs';
import { coverCounts, judge, judgeCover, kindOf, sorted } from './judge.mjs';
import { makeShooter, piecesOf, uncullable } from './shots.mjs';
import { instanceDither } from '../../game-map/src/world-real/lod.js';
import { steps } from '../../game-map/src/world-real/span-ranks.js';

const rules = drawRules({ battle: true, touch: true }), { impostor, end } = rules.lamp, focus = new Vector3();
const paint = new MeshBasicMaterial(), full = new SphereGeometry(1, 16, 8), less = new SphereGeometry(1, 6, 4), card = new BoxGeometry(1, 2, 1);
/** 가로등 하나를 표대로 세 모습으로 바꾸는 장면. `spoil` 로 하나를 어긋나게 한다. */
function lampScene(spoil = () => {}) {
  const scene = new Scene(), near = new Mesh(full, paint), mid = new Mesh(less, paint), far = new Mesh(card, paint);
  near.name = mid.name = 'Street lamps'; far.name = 'Impostor lamp';
  scene.add(near, mid, far);
  const it = { scene, near, mid, far, covered: false, pick(metres) {
    near.visible = metres < rules.lamp.lod.m[0]; mid.visible = !near.visible && metres < impostor.m; far.visible = metres >= impostor.m && metres < end.m;
    if (it.covered) near.visible = mid.visible = far.visible = false;
  } };
  spoil(it);
  return it;
}
const born = () => [];
function look(it, metres, away) {
  const shooter = makeShooter(), camera = new PerspectiveCamera(44, 2, .5, 2000), renderer = { ...shooter.stand, getContext: () => shooter.gl };
  // 위에서 내려다본다. 옆으로는 칸의 폭만큼 봐주기 때문이다.
  camera.position.set(0, metres, 0); camera.lookAt(focus); camera.updateProjectionMatrix();
  it.pick(metres);
  it.scene.updateMatrixWorld();
  return { name: `${metres}m`, away, camera, height: 663, focus, ...sorted(shooter.shoot(renderer, it.scene, camera), { camera, height: 663, rules, born: it.born ?? born, ...it.run && { scene: it.scene, renderer } }) };
}
const run = spoil => { const it = lampScene(spoil); return judge([20, 100, 185, 215, 330].map(metres => look(it, metres, metres)), { rules, born }).map(({ slot }) => slot).sort(); };

test('표대로 바뀌는 장면은 통과한다', () => assert.deepEqual(run(), []));

test('전차와의 거리로 골라 카메라를 물려도 그대로면 잡는다', () => {
  const found = run(it => { it.pick = () => { it.near.visible = true; it.mid.visible = it.far.visible = false; }; });
  assert.ok(found.includes('LOD') && found.includes('임포스터') && found.includes('끝'), found.join());
});

test('LOD 모형이 원본과 삼각형이 같으면 잡고, 재질이 바뀌면 통과한다', () => {
  assert.deepEqual(run(it => { it.mid.geometry = full; }), ['LOD']);
  assert.deepEqual(run(it => { it.mid.geometry = full; it.mid.material = new MeshBasicMaterial(); }), []);
});

test('임포스터가 이름만 있고 나오지 않으면 잡는다', () => {
  assert.deepEqual(run(it => { it.scene.remove(it.far); it.pick = metres => { it.near.visible = metres < 84; it.mid.visible = metres >= 84 && metres < 224; }; }).filter(slot => slot === '임포스터'), ['임포스터']);
  assert.ok(run(it => { const empty = new InstancedMesh(card, paint, 4), { pick } = it; empty.name = 'Impostor lamp'; empty.count = 0; it.scene.remove(it.far); it.scene.add(empty); it.pick = metres => { pick(metres); it.mid.visible = metres >= 84 && metres < 224; }; }).includes('임포스터'));
});

test('모형과 임포스터를 한 장에 함께 그리면 잡는다', () => assert.ok(run(it => { const { pick } = it; it.pick = metres => { pick(metres); if (metres >= impostor.m && metres < 190) it.mid.visible = true; }; }).includes('두 번 그림')));

test('모형 위에 쌓인 다른 물건의 임포스터는 두 번 그린 것으로 보지 않는다', () => assert.deepEqual(run(it => { const tank = new Mesh(card, paint); tank.name = 'Impostor lamp'; tank.position.y = 2.5; tank.scale.setScalar(.5); it.scene.add(tank); const { pick } = it; it.pick = metres => { pick(metres); tank.visible = metres < end.m; }; }), []));

test('폭발의 덩이가 한 점에 겹치거나 위아래로 이어진 것은 두 번 그린 것이 아니고, 같은 자리에 같은 크기로 서면 잡는다', () => {
  /** 가운데에서 `lift` m 위에 크기가 `grown` 배인 임포스터를 함께 세운다. `same` 이면 모형과 한 묶음의 두 줄이고, `laid` 는 임포스터를, `both` 는 둘 다 땅에 덧붙인 판으로 만든다. */
  const twice = ({ lift = 0, grown = 1, same = false, laid = false, both = false, owners }) => {
    const scene = new Scene(), piece = new InstancedMesh(card, paint, 2), other = new InstancedMesh(card, paint, 1);
    piece.name = 'Battle batch'; other.name = 'Impostor blast';
    piece.count = 1; piece.setMatrixAt(0, new Matrix4()); other.setMatrixAt(0, new Matrix4().makeScale(grown, grown, grown).setPosition(0, lift, 0));
    scene.add(piece, other);
    const shot = look({ scene, pick() {} }, 40), { pieces } = shot.rows.get('blast');
    if (same) for (const each of pieces) each.object = piece;
    if (owners) pieces.forEach((each, i) => { each.owner = owners[i]; });
    for (const each of pieces) if (both || laid && each.stand) each.material = new MeshBasicMaterial({ polygonOffset: true });
    return judge([shot], { rules, born }).some(({ slot }) => slot === '두 번 그림');
  };
  assert.deepEqual([twice({}), twice({ grown: .8 }), twice({ same: true }), twice({ both: true })], [true, true, true, true]);
  assert.deepEqual([twice({ lift: .5, grown: .8 }), twice({ grown: .8, same: true }), twice({ laid: true })], [false, false, false]);
  // 효과를 모르면 한 버퍼에서 주인이 다른 두 줄만 다른 덩이다. 주인이 같거나, 버퍼가 다르거나, 한쪽의 주인을 모르면 그대로 잡는다.
  const rows = {}, first = { rows, key: '0 0 0 1' }, next = { rows, key: '0 0 0 2' };
  assert.deepEqual([[first, next], [first, { ...first }], [first, { rows: {}, key: next.key }], [first, undefined]].map(owners => twice({ same: true, owners })), [false, true, true, true]);
  const owner = effect => {
    const geometry = new InstancedBufferGeometry();
    rowList(geometry, 1, effect);
    return ownerOf(geometry, 0);
  };
  const fire = owner('flame'), dust = owner('dust');
  assert.equal(twice({ owners: [fire, dust], lift: .11 }), false);
  assert.equal(twice({ owners: [dust, fire] }), false);
  assert.equal(twice({ owners: [fire, { ...fire }] }), true);
  assert.equal(twice({ owners: [fire, owner('flame')] }), true);
  assert.equal(twice({ owners: [fire, owner()] }), true);
  assert.equal(twice({ owners: [fire, { ...fire, effect: 'dust' }] }), true);
  assert.equal(twice({ owners: [first, { ...first }] }), true, '한 줄을 두 메시가 함께 그린다');
});

test('비스듬한 긴 줄기는 끝만 화면에 들어도 화면 안이고, 통째로 벗어나면 잡는다', () => {
  // 카메라는 40m 위에서 아래를 본다. 두 줄기 모두 가운데의 공은 화면 밖이다.
  const caught = (from, to) => {
    const geometry = new InstancedBufferGeometry().copy(new PlaneGeometry(2, 1, 1, 72)), scene = new Scene(); geometry.instanceCount = 1;
    const smoke = new Mesh(geometry, new ShaderMaterial({ uniforms: { start: { value: new Vector3(...from) }, stop: { value: new Vector3(...to) } }, vertexShader: 'uniform vec3 start, stop; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(mix(start, stop, position.y + .5) + vec3(position.x, 0., 0.), 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' }));
    smoke.name = 'Salvo smoke'; scene.add(smoke);
    const shot = look({ scene, run: true, pick() {} }, 40);
    assert.equal(shot.rows.get('salvo').pieces.length, 1);
    return judge([shot], { rules, born }).some(({ slot }) => slot === '화면 밖');
  };
  assert.deepEqual([caught([0, 0, 0], [200, 200, 200]), caught([60, 60, 60], [200, 200, 200])], [false, true]);
});

test('유리만 제 메시로 남은 적은 한 기의 길이와 자리로 단계를 고른다', () => {
  const glass = new Mesh(new BoxGeometry(3, 1, 1), paint), root = new Group(), scene = new Scene();
  root.add(glass); scene.add(root);
  const late = (metres, whole) => { const ask = Object.assign(() => [], { state: () => 'enemy', whole }); return judge([look({ scene, pick() {}, born: ask }, metres)], { rules, born: ask }).filter(({ slot }) => slot === '임포스터').map(({ why }) => why.split(':')[0]); };
  const unit = () => ({ root, at: new Vector3(), size: 15 });
  assert.deepEqual([late(90, unit), late(90, undefined).length > 0, late(260, unit).length > 0], [[], true, true]);
  // 게임은 단계를 바꾸고 1.5초 동안 머문다. 그 사이에 가까웠던 단계는 봐주고, 그동안 내내 멀었으면 잡는다.
  assert.deepEqual([90, 250].map(metres => late(260, () => ({ ...unit(), metres })).length > 0), [false, true]);
});

test('부서진 건물의 바닥판은 이끄는 기둥의 거리로 보고, 기둥까지 멀면 잡는다', () => {
  const slab = new Mesh(new BoxGeometry(8, 1, 8), paint), lead = new Mesh(card, paint), scene = new Scene();
  lead.geometry.computeBoundingSphere(); slab.name = 'Ruin core'; slab.userData.lead = lead; scene.add(slab);
  const late = (metres, high) => { lead.position.y = high; lead.updateMatrixWorld(); return judge([look({ scene, pick() {} }, metres)], { rules, born }).some(({ slot }) => slot === '임포스터'); };
  assert.deepEqual([late(80, 40), late(80, 0)], [false, true]);
});

test('한 덩이로 된 물결은 삼각형이 아니라 전체의 크기로 단계를 보고, 작아져도 결을 그대로 읽으면 잡는다', () => {
  const grain = Object.assign(new DataTexture(new Uint8Array(4), 1, 1), { wrapS: RepeatWrapping, wrapT: RepeatWrapping });
  const kept = size => {
    const uniforms = { time: { value: 0 }, grain: { value: grain }, stageEdges: { value: [rules.splash.lod.px[0], rules.splash.impostor.px] } };
    const water = new Mesh(new PlaneGeometry(size, size, 24, 24).rotateX(-Math.PI / 2), new ShaderMaterial({ uniforms, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float time; uniform sampler2D grain; varying vec2 at; void main() { gl_FragColor = texture2D(grain, at + time); }' }));
    const scene = new Scene(), battle = new Group(), car = new Group();
    water.name = 'Ford water'; battle.name = 'Battle'; scene.add(battle); battle.add(car); car.add(water);
    const shots = [8, 10, 100].map(metres => look({ scene, run: true, pick() { uniforms.time.value += .1; } }, metres));
    return judge(shots, { rules, born }).some(({ slot }) => slot === 'LOD');
  };
  assert.deepEqual([kept(20), kept(2)], [false, true]);
});

test('삼각형 0개인 드로우콜을 잡는다', () => assert.deepEqual(run(it => { const empty = new Mesh(new PlaneGeometry(), paint); empty.name = 'Street posts'; empty.geometry.setDrawRange(0, 0); it.scene.add(empty); }), ['빈 드로우콜']));

test('이름을 모르는 메시가 월드에 들어오면 표를 거치지 않아도 잡는다', () => {
  const [found] = judge([look(lampScene(({ scene }) => scene.add(new Mesh(card, paint))), 20)], { rules, born });
  assert.equal(found.slot, '종류');
  assert.match(found.why, /표에 없는 메시/);
  // 이름이 있어도 표에 없는 것이면 같다.
  const named = new Mesh(card, paint);
  named.name = 'Fountain';
  assert.equal(judge([look(lampScene(({ scene }) => scene.add(named)), 20)], { rules, born })[0].slot, '종류');
});

test('전투 묶음에 든 새 메시도 원래 물체로 가려 잡는다', () => {
  const batch = new InstancedMesh(card, paint, 1), inner = new Mesh(card, paint), find = Object.assign(() => [], { source: object => object === batch ? inner : undefined });
  batch.name = 'Battle batch';
  assert.equal(kindOf(batch, born).kind, 'blast');
  assert.equal(kindOf(batch, find), undefined);
  inner.name = 'Fallen lamp post';
  assert.equal(kindOf(batch, find).kind, 'fallenLamp');
});

test('상태로 종류를 정한 것도 임포스터 재질이나 이름이면 임포스터로 센다', () => {
  const span = new Mesh(card, paint), ask = Object.assign(() => [], { state: object => object === span ? 'deck' : undefined }), drawn = name => new MeshBasicMaterial({ name });
  assert.deepEqual(kindOf(span, ask, drawn('Bridge deck')), { kind: 'deck', stand: false });
  for (const name of ['Impostor bridge', 'Impostor rail', 'Impostor deck']) assert.deepEqual(kindOf(span, ask, drawn(name)), { kind: 'deck', stand: true });
  // 전투 묶음으로 모아 그려도 그린 재질로 가린다.
  const batch = new InstancedMesh(card, paint, 1), both = Object.assign(() => [], { state: ask.state, source: object => object === batch ? span : undefined });
  batch.name = 'Battle batch';
  assert.deepEqual(kindOf(batch, both, drawn('Impostor deck')), { kind: 'deck', stand: true });
  // 다리의 임포스터 재질로 그린 끊긴 상판도 상판의 임포스터가 나온 것이다.
  const scene = new Scene();
  span.material = drawn('Impostor bridge'); scene.add(span);
  assert.ok(look({ scene, pick() {}, born: ask }, 160).shown.has('deck'));
  span.name = 'Impostor deck';
  assert.equal(kindOf(span, ask, paint).stand, true);
});

test('여러 종류가 섞인 상자 묶음은 줄마다의 종류로 끝을 본다', () => {
  const { parkedCar, lamp } = rules, most = metres => metres * (1 + hold);
  /** 위에서 `metres` m 내려다본 상자 하나마다의 답. `lines` 는 게임이 넘긴 줄마다의 종류다. */
  const past = (metres, lines, size = 1) => {
    const mesh = new InstancedMesh(new BoxGeometry(size, size, size), paint, 2), scene = new Scene();
    mesh.name = 'Impostor parkedCar lamp sign'; mesh.setMatrixAt(0, new Matrix4()); mesh.setMatrixAt(1, new Matrix4().makeTranslation(3, 0, 0));
    scene.add(mesh);
    const own = Object.assign(() => [], { boxes: object => object === mesh ? lines : undefined });
    return judge([look({ scene, pick() {}, born: own }, metres)], { rules, born: own }).filter(({ slot }) => slot === '끝').map(({ kind }) => kind).sort();
  };
  const between = (most(lamp.end.m) + parkedCar.end.m) / 2, beyond = most(parkedCar.end.m) + 20, cars = [{ kind: 'parkedCar' }, { kind: 'parkedCar' }], unknown = [undefined, undefined];
  assert.ok(most(lamp.end.m) < between && between < parkedCar.end.m);
  assert.deepEqual(past(between, cars), []);
  assert.deepEqual(past(between, [{ kind: 'parkedCar' }, { kind: 'lamp' }]), ['lamp']);
  assert.deepEqual(past(beyond, cars), ['parkedCar']);
  // 간판은 칸의 가장 큰 것의 길이로 끝을 정한다.
  assert.deepEqual(past(beyond, [{ kind: 'sign' }, { kind: 'sign' }], .5), ['sign']);
  assert.deepEqual(past(beyond, [{ kind: 'sign', size: 8 }, { kind: 'sign', size: 8 }], .5), []);
  // 종류를 모르는 줄은 거리의 끝이 가장 먼 것과 화소로 정한 끝을 모두 넘어야 끝을 넘은 것이다.
  assert.deepEqual(past(between, unknown, .5), []);
  assert.deepEqual(past(beyond, unknown, .5), ['parkedCar']);
  assert.deepEqual(past(beyond, unknown, 4), []);
  // 줄의 수가 맞지 않으면 적힌 종류를 믿지 않는다.
  assert.deepEqual(past(between, [{ kind: 'lamp' }], .5), []);
});

test('차 한 대의 상자는 차가 화면에 걸치면 함께 보내고, 차가 통째로 화면 밖이면 잡는다', () => {
  /** 앞에서 100m 물러나 본 차의 몸통(4.6m)과 작은 지붕 상자. `beyond` 는 몸통의 가운데가 화면 끝에서 나간 거리(m)다. 화면 안에 다른 차 한 대가 있어 메시는 늘 그린다. */
  const sent = (beyond, lines) => {
    const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), paint, 3), scene = new Scene(), eye = new PerspectiveCamera(44, 2, .5, 4000), edge = Math.tan(22 * Math.PI / 180) * 2 * 100;
    mesh.name = 'Impostor movingCar';
    mesh.setMatrixAt(0, new Matrix4().makeScale(4.6, .8, 1.8).setPosition(edge + beyond, 0, 0)); mesh.setMatrixAt(1, new Matrix4().makeScale(.6, .1, .6).setPosition(edge + beyond + 2, .5, 0)); mesh.setMatrixAt(2, new Matrix4());
    scene.add(mesh); scene.updateMatrixWorld();
    eye.position.z = 100; eye.updateMatrixWorld();
    const own = Object.assign(() => [], { boxes: object => object === mesh ? [...lines, { thing: {} }] : undefined }), shooter = makeShooter(), renderer = { ...shooter.stand, getContext: () => shooter.gl };
    return judge([{ name: '100m', camera: eye, height: 663, focus: new Vector3(), ...sorted(shooter.shoot(renderer, scene, eye), { camera: eye, height: 663, rules, born: own }) }], { rules, born: own }).filter(({ slot }) => slot === '화면 밖').map(({ why }) => why);
  };
  const one = {}, car = [{ thing: one }, { thing: one }], apart = [{ thing: {} }, { thing: {} }];
  assert.deepEqual(sent(2, car), []);
  assert.deepEqual(sent(2, apart), ['100m: 화면 밖에 있는 1개를 보냅니다'], '다른 차의 작은 상자는 따로 본다');
  assert.deepEqual(sent(8, car), ['100m: 화면 밖에 있는 2개를 보냅니다'], '차가 통째로 화면 밖이다');
});

test('단계를 바꾸는 동안 반대 화소에 남는 모형과 임포스터는 함께 그린 것이 아니다', () => {
  /** 같은 자리에 선 옥상 계단실의 모형과 임포스터 상자. `leave` 와 `come` 은 게임이 적는 점묘의 값이고 0 이면 모두 그린다. */
  const both = (leave, come, patched = true, names = ['Roof props stair', 'Impostor roofRoom roofPiece roofFan'], shade = false) => {
    const scene = new Scene();
    for (const [name, value] of [[names[0], leave], [names[1], come]]) {
      const material = new MeshBasicMaterial({ polygonOffset: shade && value === undefined }), mesh = new InstancedMesh(new BoxGeometry(3, 2, 3), material, 1);
      if (patched && value !== undefined) instanceDither(material);
      if (value !== undefined) mesh.geometry.setAttribute('lodDither', new Float32BufferAttribute([value], 1));
      mesh.name = name; mesh.setMatrixAt(0, new Matrix4()); scene.add(mesh);
    }
    return judge([look({ scene, pick() {}, born: () => [] }, 60)], { rules, born: () => [] }).some(({ slot }) => slot === '두 번 그림');
  };
  assert.equal(both(-1.4, 1.4), false);
  assert.equal(both(0, 0), true);
  assert.equal(both(0, 1.4), true, '앞 단계가 화소를 비우지 않는다');
  assert.equal(both(-1.4, 1.7), true, '두 몫이 겹친다');
  assert.equal(both(-1.4, 1.4, false), true, '점묘를 넣지 않은 재질은 모든 화소를 그린다');
  // 달리는 차의 바닥 그늘은 점묘가 없다. 차가 상자로 바뀌는 동안에만 상자 밑에 남는다.
  const cars = ['Moving shade', 'Impostor movingCar'];
  assert.equal(both(undefined, 1.4, true, cars, true), false);
  assert.equal(both(undefined, 0, true, cars, true), true, '다 바뀐 상자 밑에 그늘을 따로 깔았다');
  assert.equal(both(undefined, 1.4, true, cars), true, '그늘이 아닌 모형은 점묘를 해야 한다');
});

test('같은 옥상 원본의 점묘 시작값만 두 번 그림에서 뺀다', async t => {
  const { makeRoofProps, roofLists } = await import('../../game-map/src/world-real/roof-props.js');
  const camera = new PerspectiveCamera(44, 2, .5, 2000);
  function switching(from, to) {
    const roof = makeRoofProps(undefined, { now: () => 100 }), lists = roofLists();
    t.after(() => roof.dispose());
    lists.stair = [0, -1.2, 0, 0, 1, 1, 0];
    for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
    roof.add('tile', [0, 0], lists);
    for (const metres of [from, to]) {
      camera.position.z = metres;
      camera.updateMatrixWorld();
      roof.update(camera, camera.position, true);
    }
    const model = roof.group.children.find(mesh => mesh.name === 'Roof props stair');
    const box = roof.group.children.find(mesh => mesh.name === 'Impostor roofRoom roofPiece roofFan');
    for (const mesh of [model, box]) mesh.layers.enable(0);
    assert.deepEqual([model.count, box.count], [1, 1]);
    assert.deepEqual([model, box].map(mesh => mesh.geometry.attributes.lodDither.getX(0)), from > to ? [1, -1] : [-1, 1]);
    return { roof, model, box };
  }

  const nearer = switching(111, 100), farther = switching(100, 119), other = switching(100, 119);
  const scene = new Scene(), found = (...roofs) => {
    scene.clear();
    scene.add(...roofs.map(({ roof }) => roof.group));
    const shot = look({ scene, pick() {}, run: true }, 60);
    assert.deepEqual([shot.rows.get('roofRoom').sent, shot.rows.get('roofRoom').triangles], [2, 38]);
    return judge([shot], { rules, born }).filter(row => row.kind === 'roofRoom' && row.slot === '두 번 그림').length;
  };
  assert.equal(found(nearer), 0);
  assert.equal(found(farther), 0);

  const oldMaterial = farther.box.material, withoutDither = new MeshBasicMaterial();
  t.after(() => withoutDither.dispose());
  withoutDither.customProgramCacheKey = () => 'instance-dither';
  farther.box.material = withoutDither;
  assert.equal(found(farther), 1, '프로그램 이름이 같아도 점묘 식이 없으면 잡는다');
  farther.box.material = oldMaterial;

  farther.box.visible = false;
  other.model.visible = false;
  assert.equal(found(farther, other), 1, '같은 자리라도 원본이 다른 줄을 뺄 수 없다');
});

test('차가 상자로 바뀌든 상자에서 돌아오든 바닥 그늘은 모형의 것이고, 두 몫이 어긋나면 잡는다', () => {
  /** 한 자리에 세운 [이름, 점묘의 값, { 점묘를 넣은 재질인지, 땅에 덧붙인 판인지, 높이 }]들. 값이 없으면 점묘의 속성도 없다. */
  const twice = (...parts) => {
    const scene = new Scene();
    for (const [name, value, { patched = value !== undefined, laid = false, y = 0 } = {}] of parts) {
      const material = new MeshBasicMaterial({ polygonOffset: laid }), mesh = new InstancedMesh(new BoxGeometry(3, 2, 3), material, 1);
      if (patched) instanceDither(material);
      if (value !== undefined) mesh.geometry.setAttribute('lodDither', new Float32BufferAttribute([value], 1));
      mesh.name = name; mesh.setMatrixAt(0, new Matrix4().makeTranslation(0, y, 0)); scene.add(mesh);
    }
    return judge([look({ scene, pick() {} }, 60)], { rules, born }).some(({ slot }) => slot === '두 번 그림');
  };
  const body = (value, more) => ['Moving cars', value, more], box = (value, more) => ['Impostor movingCar', value, more], shade = (more, value) => ['Moving shade', value, { laid: true, ...more }], plain = { patched: false };
  for (const way of [1, -1]) {
    for (const part of [1.0333333, 1.4, 1.9333333]) assert.equal(twice(body(-way * part), box(way * part), shade()), false, `${way} ${part}`);
    // 그늘이 있든 없든 본체와 상자의 몫이 맞지 않으면 그대로 잡는다.
    for (const under of [[], [shade()]]) {
      assert.equal(twice(body(-way * 1.4), box(way * 1.7), ...under), true, '두 몫이 다르다');
      assert.equal(twice(body(way * 1.4), box(way * 1.4), ...under), true, '두 부호가 같다');
      assert.equal(twice(body(-way * 1.4, plain), box(way * 1.4), ...under), true, '본체의 재질에 점묘가 없다');
      assert.equal(twice(body(-way * 1.4), box(way * 1.4, plain), ...under), true, '상자의 재질에 점묘가 없다');
      assert.equal(twice(body(-way * 2), box(way * 2), ...under), true, '바뀌는 중의 값이 아니다');
    }
  }
  // 다 바뀌면 둘 가운데 하나만 선다.
  assert.deepEqual([twice(body(0), shade()), twice(box(0)), twice(body(0), box(0)), twice(box(0), shade())], [false, false, true, true]);
  assert.equal(twice(box(-1.4), shade()), true, '들어오는 본체 없이 떠나는 상자 밑에 그늘만 깔았다');
  assert.equal(twice(body(-1.4), box(1.4), shade({ laid: false })), true, '땅에 덧붙인 판이 아니면 그늘이 아니다');
  assert.equal(twice(body(-1.4), box(1.4), shade({}, 0)), true, '점묘의 값이 있는 판은 제 값으로 본다');
  // 고가 위와 아래처럼 자리는 같고 높이가 다른 두 차는 저마다 제 상자와 견준다.
  const high = { y: 20 };
  assert.equal(twice(body(-1.4), box(1.4), shade(), body(1.7, high), box(-1.7, high), shade(high)), false);
  assert.equal(twice(box(0), shade(), body(-1.4, high), box(1.4, high), shade(high)), true, '위의 차가 바뀌는 중이어도 아래의 다 바뀐 상자 밑의 그늘은 잡는다');
});

test('게임의 글에서 상자를 적는 곳마다 종류를 넘기게 바꾼다', () => {
  const root = new URL('../../game-map/src/', import.meta.url), read = url => readFileSync(url, 'utf8'), notes = (path, word) => { const url = new URL(path, root).href, made = noteBoxes(url, read); assert.notEqual(made, read(new URL(url)), path); return made.split(word).length - 1; };
  assert.equal(notes('world-real/detail-range/fill.js', 'dither, named[crowd.mesh.name])'), read(new URL('world-real/detail-range/fill.js', root)).split('boxes.put(').length - 1);
  assert.equal(notes('world-real/detail-range/boards.js', "dither, { kind: 'sign'"), 1);
  assert.equal(notes('battle/shelf-view.js', '{ kind: slot.model.kind })'), read(new URL('battle/shelf-view.js', root)).split('own.put(').length - 1);
  assert.equal(notes('world-real/detail-range/boxes.js', 'function plainBoxes('), 1);
  assert.equal(noteBoxes(new URL('world-real/lod.js', root).href, read), undefined);
});

test('화면 밖 컬링을 끄거나 경계를 무한대로 두거나 덮어쓰면 잡는다', () => {
  const mesh = change => { const made = new Mesh(card.clone(), paint); change(made); made.updateMatrixWorld(); return uncullable(made, 40_000); };
  assert.equal(mesh(() => {}), undefined);
  for (const change of [made => { made.frustumCulled = false; }, made => { made.geometry.boundingSphere = new Sphere(new Vector3(), Infinity); }, made => { made.geometry.boundingSphere = new Sphere(new Vector3(), 50_000); }, made => { made.intersectsFrustum = () => true; }]) assert.ok(mesh(change));
});

test('가렸다는 답을 쓰지 않거나 늘 가리지 않았다고 답하면 잡는다', () => {
  const answer = (it, asked = 10, hid = 3) => { const free = look(it, 100); it.covered = true; const shut = look(it, 100); it.covered = false; return judgeCover({ free, shut, asked, hid }, { rules, born }).map(({ why }) => why); };
  assert.deepEqual(answer(lampScene()), []);
  assert.match(answer(lampScene(it => { it.pick = () => { it.near.visible = it.far.visible = false; }; }))[0], /그대로 보냅니다/);
  assert.match(answer(lampScene(), 10, 0)[0], /모두 가리지 않았다/);
  assert.match(answer(lampScene(), 0, 0)[0], /한 번도 부르지/);
});

test('가린 데서만 보이는 재질은 가렸을 때 남아도 되고, 깊이를 견주지 않는 재질은 보통 재질과 똑같이 본다', () => {
  const answer = (material, sends) => {
    const mesh = new Mesh(new PlaneGeometry(4, 4), material), scene = new Scene();
    mesh.name = 'Street lamps'; scene.add(mesh);
    const shot = covered => { mesh.visible = sends(covered); return look({ scene, pick() {} }, 20); };
    return judgeCover({ free: shot(false), shut: shot(true), asked: 3, hid: 3 }, { rules, born }).map(({ why }) => why.split(' 삼각형')[0]);
  }, always = () => true, open = covered => !covered, through = () => new MeshBasicMaterial({ depthFunc: GreaterDepth }), over = () => new MeshBasicMaterial({ depthTest: false });
  assert.deepEqual(answer(through(), always), []);
  assert.deepEqual(answer(over(), open), []);
  assert.deepEqual(answer(over(), always), ['모두 가렸다고 답해도']);
});

test('가림 장면은 제출이 0인 종류와 별도 깊이 경로, 모드에 없는 종류를 구분해 적는다', () => {
  const free = { rows: new Map() }, shut = { name: '가림 60m', rows: new Map([
    ['mark', { through: { calls: 1 } }], ['sky', { front: { calls: 1 } }],
  ]) };
  const walk = drawRules({ touch: true }), recorded = coverCounts({ free, shut }, walk);
  assert.equal(recorded.name, '가림 60m');
  assert.deepEqual(recorded.kinds.lamp, { path: 'target', free: 0, shut: 0, submitted: false });
  assert.deepEqual(recorded.kinds.enemy, { path: 'absent', free: 0, shut: 0, submitted: false });
  assert.deepEqual(recorded.kinds.sky, { path: 'separate', free: 0, shut: 1, submitted: true });
  assert.deepEqual(recorded.kinds.mark, { path: 'separate', free: 0, shut: 0, submitted: true });
  free.rows.set('mark', { front: { calls: 2 } });
  assert.deepEqual(coverCounts({ free, shut }, walk).kinds.mark, { path: 'target', free: 2, shut: 0, submitted: true });
});

test('가리개로 완전히 숨은 묶음에서 한 줄만 남아도 장과 생성 위치를 적는다', () => {
  const scene = new Scene(), camera = new PerspectiveCamera(44, 2, .5, 2000);
  const shooter = makeShooter(), renderer = { ...shooter.stand, getContext: () => shooter.gl };
  const lamps = new InstancedMesh(new BoxGeometry(2, 2, 2), paint, 21), matrix = new Matrix4();
  const xs = Array.from({ length: 21 }, (_, index) => index < 20 ? index - 10 : 50);
  const wall = Float64Array.of(0, -30, -60, 30, -60, -20, 20);
  const origin = mesh => mesh === lamps ? ['game-map/src/world-real/street-objects.js:42'] : [];
  lamps.name = 'Street lamps';
  scene.add(lamps);
  camera.updateMatrixWorld();

  const hidden = x => coveredByBuildings(camera, x - 1, -1, -101, x + 1, 1, -99);
  function shot(name, hides, missed) {
    const sent = xs.filter((x, index) => index === missed || !hides(x));
    lamps.count = sent.length;
    for (const [line, x] of sent.entries()) lamps.setMatrixAt(line, matrix.makeTranslation(x, 0, -100));
    lamps.computeBoundingSphere();
    scene.updateMatrixWorld();
    return { name, ...sorted(shooter.shoot(renderer, scene, camera), { camera, height: 663, rules, born: origin }) };
  }

  drawBuildingCover(camera, wall, wall.length);
  try {
    assert.ok(xs.slice(0, 20).every(hidden));
    assert.equal(hidden(50), false, '벽 가장자리에 걸쳐 보이는 가로등');
    const real = shot('실제 가리개', hidden);
    assert.deepEqual(real.rows.get('lamp').pieces.map(({ at }) => at.x), [50]);

    const free = shot('가림 없이 21개', () => false);
    const strict = shot('모두 가린 장', () => true);
    const leak = shot('모두 가려도 한 줄이 남은 장', () => true, 3);
    const check = shut => judgeCover({ free, shut, asked: xs.length, hid: xs.filter(hidden).length }, { rules, born: origin });
    assert.equal(free.rows.get('lamp').front.triangles, 21 * 12);
    assert.deepEqual(check(strict), []);
    assert.deepEqual(coverCounts({ free, shut: strict }, rules).kinds.lamp, { path: 'target', free: 1, shut: 0, submitted: true });
    assert.equal(leak.rows.get('lamp').front.triangles, 12);
    const [failure, ...extra] = check(leak);
    assert.deepEqual(extra, []);
    assert.deepEqual([failure.kind, failure.slot], ['lamp', '오클루전']);
    assert.match(failure.why, /252개 가운데 12개.*모두 가려도 한 줄이 남은 장/);
    assert.match(failure.at, /제출 행 0 .*\(-7\.00, 0\.00, -100\.00\).*Street lamps.*street-objects\.js:42/);
  } finally {
    drawBuildingCover(camera, wall, 0);
  }
  assert.ok(xs.every(x => !hidden(x)));
  assert.equal(shot('가리개 해제', hidden).rows.get('lamp').pieces.length, 21);
});

test('가렸다고 답한 장에 삼각형이 없는 점 명령이 남아도 실패한다', () => {
  const scene = new Scene(), points = new Points(card);
  points.name = 'Season air';
  scene.add(points);
  const shut = look({ scene, pick() {} }, 20);
  const free = { rows: new Map() };
  const [failure] = judgeCover({ free, shut, asked: 1, hid: 1 }, { rules, born });
  assert.equal(shut.rows.get('blast').front.triangles, 0);
  assert.deepEqual(coverCounts({ free, shut }, rules).kinds.blast, { path: 'target', free: 0, shut: 1, submitted: true });
  assert.equal(failure.kind, 'blast');
  assert.match(failure.at, /Season air/);
});

test('인스턴스는 놓인 자리마다 거리를 잰다', () => {
  const many = new InstancedMesh(full, paint, 2), scene = new Scene();
  many.name = 'Street lamps';
  many.setMatrixAt(0, new Matrix4()); many.setMatrixAt(1, new Matrix4().makeTranslation(0, -400, 0));
  scene.add(many);
  const { rows } = look({ scene, pick() {} }, 20);
  assert.deepEqual(rows.get('lamp').pieces.map(({ metres }) => Math.round(metres)), [19, 419]);
});

test('색인 없는 묶음의 명령은 시작과 길이를 꼭짓점의 수로 적는다', () => {
  const shooter = makeShooter(), scene = new Scene(), camera = new PerspectiveCamera(), renderer = { ...shooter.stand, getContext: () => shooter.gl }, geometry = new BoxGeometry().toNonIndexed(), multi = shooter.gl.getExtension('WEBGL_multi_draw');
  // 지도가 바꿔 끼운 그리기(part-spans.js)처럼 묶음의 목록을 한 번에 보낸다. 목록은 큰 배열의 가운데에서 시작한다.
  renderer.renderBufferDirect = () => multi.multiDrawArraysWEBGL(4, Int32Array.of(9, 0, 12), 1, Int32Array.of(9, 6, 3), 1, 2);
  camera.position.z = 9; camera.updateMatrixWorld();
  scene.add(new Mesh(geometry, paint)); scene.updateMatrixWorld();
  assert.deepEqual(shooter.shoot(renderer, scene, camera).map(({ ranges }) => ranges), [[[0, 6], [12, 3]]]);
});

test('이웃한 구간을 이어 보낸 명령은 구간마다 가르고 게임이 단계를 고르는 상자로 잰다', () => {
  const geometry = new BufferGeometry(), counts = [6, 3, 0, 9], sizes = new Uint32Array(4 * steps), start = new Uint32Array(4);
  let from = 0;
  counts.forEach((count, i) => { start[i] = from; sizes.fill(count, i * steps, (i + 1) * steps); from += count; });
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(54), 3));
  geometry.userData.spans = { count: 4, start, sizes, boxes: Float32Array.from([0, 0, 0, 10, 4, 2, 20, 0, 0, 30, 8, 2, 0, 0, 0, 0, 0, 0, 60, 0, 0, 62, 40, 2]) };
  const object = new Mesh(geometry, paint);
  object.position.set(100, 0, 0); object.updateMatrixWorld();
  const pieces = piecesOf({ object, geometry, instances: 1, ranges: [[0, 9], [9, 3], [15, 3]] });
  assert.deepEqual(pieces.map(({ triangles, long, box }) => [triangles, long, box.min.x]), [[2, 10, 100], [1, 10, 120], [2, 40, 160]]);
  assert.equal(new Set(pieces.map(({ key }) => key)).size, 3);
});
