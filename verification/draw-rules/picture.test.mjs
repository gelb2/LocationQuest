// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 셰이더를 돌려 보는 판정, 그림자를 그리는 장, 화면마다의 끝, 구간별 셈, 기억해 둔 답. 어긋난 것을 하나씩 넣고 그때마다 잡는지 본다.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { BoxGeometry, BufferAttribute, BufferGeometry, DataTexture, DirectionalLight, GreaterDepth, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { drawRules } from '../../game-map/src/shared/draw-rules.js';
import { steps } from '../../game-map/src/world-real/span-ranks.js';
import { items, phone, redrawn } from '../test-gate/budget.mjs';
import { averages, casts, itemOf, overBudget, shadowOf, tableOf, tally } from './counts.mjs';
import { prepared, shader } from './glsl.mjs';
import { judge, judgeCover, sorted, unseen } from './judge.mjs';
import { hashOf, remember, remembered, roomFor } from './memo.mjs';
import { kinds } from './scene.mjs';
import { makeShooter } from './shots.mjs';

const fight = drawRules({ battle: true, touch: true }), walk = drawRules({ battle: false, touch: true }), focus = new Vector3(), born = () => ['game-map/src/made.js:7'], height = 663;
const noise = Object.assign(new DataTexture(new Uint8Array(4), 1, 1), { wrapS: RepeatWrapping, wrapT: RepeatWrapping });
const slots = found => [...new Set(found.map(({ slot }) => slot))].sort();
/** 앞에서 `metres` m 물러나 한 장을 찍고 판정에 넘길 꼴로 준다. 그림자도 함께 센다. */
function shot(scene, metres, { rules = fight, away, above, sun, from = new Vector3(0, 0, metres) } = {}) {
  const shooter = makeShooter(), renderer = { ...shooter.stand, getContext: () => shooter.gl }, camera = new PerspectiveCamera(44, 2, .5, 4000);
  camera.position.copy(from); camera.lookAt(focus); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  const seen = { camera, height, rules, born, scene, renderer };
  return { name: `${metres}m`, away, above, camera, height, focus, ...sorted(shooter.shoot(renderer, scene, camera), { ...seen, shadow: sun ? shooter.shade(renderer, sun, scene, camera) : [] }) };
}
const sceneOf = (...meshes) => { const scene = new Scene(); scene.add(...meshes); return scene; }, named = (mesh, name) => Object.assign(mesh, { name });

/** 폭발의 판. `paint` 는 화소 셰이더의 몸이다. */
function puff(paint, { uniforms = {}, geometry = new PlaneGeometry(2, 2), name = 'Battle dust' } = {}) {
  const material = new ShaderMaterial({ transparent: true, uniforms: { picture: { value: noise }, seconds: { value: 0 }, ...uniforms },
    vertexShader: 'varying vec2 at; varying float away; void main() { at = uv; vec4 seen = modelViewMatrix * vec4(position, 1.); away = -seen.z; gl_Position = projectionMatrix * seen; }',
    fragmentShader: `uniform sampler2D picture; uniform float seconds, near; varying vec2 at; varying float away; void main() { ${paint} }` });
  const mesh = named(new InstancedMesh(geometry, material, 1), name);
  mesh.setMatrixAt(0, new Matrix4());
  return mesh;
}
/** 시각이 가는 동안 두 장을 찍어 뒤의 장을 판정한다. */
function burning(mesh, metres = 200) {
  const scene = sceneOf(mesh);
  shot(scene, metres);
  mesh.material.uniforms.seconds.value += .1;
  return judge([shot(scene, metres)], { rules: fight, born });
}

test('셰이더의 매크로는 바뀐 자리부터 새 값으로 펴진다', () => {
  const run = shader(prepared('#define many 2.\nuniform float x;\nvoid main() { float a = many;\n#undef many\n#define many 5.\n gl_FragColor = vec4(a, many, x, 1.); }'));
  run.set('x', 3); run.run();
  assert.deepEqual(run.get('gl_FragColor'), [2, 5, 3, 1]);
});

test('멀리 있는 폭발은 멈춘 그림을 한 번만 읽는 판이면 임포스터다', () => assert.deepEqual(slots(burning(puff('gl_FragColor = texture2D(picture, at);'))), []));

test('판이라도 그림을 두 번 읽거나, 움직이는 잡음을 읽거나, 두께가 있으면 임포스터가 아니다', () => {
  for (const [body, more] of [['gl_FragColor = texture2D(picture, at) * texture2D(picture, at * 2.);'], ['gl_FragColor = texture2D(picture, at + seconds);'], ['gl_FragColor = texture2D(picture, at);', { geometry: new SphereGeometry(1, 8, 6) }]])
    assert.ok(slots(burning(puff(body, more))).includes('임포스터'), body);
});

test('땅에 누운 띠의 표시는 판으로 본다', () => {
  // 대각선 5.7m 는 600m 에서 7.7화소라, 표시가 임포스터여야 하는 10화소보다 작다.
  const strip = tilt => { const mesh = named(new Mesh(new PlaneGeometry(4, 4).rotateX(-Math.PI / 2 + tilt), new MeshBasicMaterial()), 'Aim ring'); return slots(judge([shot(sceneOf(mesh), 600, { rules: walk, from: new Vector3(0, 480, 360) })], { rules: walk, born })); };
  assert.deepEqual(strip(0), []);
  assert.ok(strip(1.2).includes('임포스터'));
});

test('물가의 반짝이는 줄은 그림을 읽지 않는 누운 띠일 때만 멀리서도 선다', () => {
  const strip = (body, tilt = 0) => {
    const material = new ShaderMaterial({ transparent: true, uniforms: { picture: { value: noise } }, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform sampler2D picture; varying vec2 at; void main() { ${body} }` });
    const mesh = named(new Mesh(new PlaneGeometry(6, 6).rotateX(-Math.PI / 2 + tilt), material), 'River shore'), far = fight.ground.impostor.m * 1.4;
    return slots(judge([shot(sceneOf(mesh), far, { rules: fight, from: new Vector3(0, far * .5, far * .87) })], { rules: fight, born }));
  };
  assert.deepEqual(strip('gl_FragColor = vec4(at, 0., .4);'), []);
  assert.ok(strip('gl_FragColor = texture2D(picture, at) * texture2D(picture, at * 2.);').includes('임포스터'), '그림을 두 번 읽는다');
  assert.ok(strip('gl_FragColor = vec4(at, 0., .4);', 1.2).includes('임포스터'), '누운 띠가 아니다');
});

test('거리로 갈리는 셰이더는 표의 값을 uniform 으로 받아야 한다', () => {
  const edge = fight.ground.lod.m[0], look = (body, value) => {
    const material = new ShaderMaterial({ uniforms: { picture: { value: noise }, near: { value } }, vertexShader: 'varying vec2 at; varying float away; void main() { at = uv; vec4 seen = modelViewMatrix * vec4(position, 1.); away = -seen.z; gl_Position = projectionMatrix * seen; }',
      fragmentShader: `uniform sampler2D picture; uniform float near; varying vec2 at; varying float away; void main() { ${body} }` }), mesh = named(new Mesh(new PlaneGeometry(2, 2), material), 'Ground');
    return judge([10, 200].map(metres => shot(sceneOf(mesh), metres)), { rules: fight, born }).filter(({ slot }) => slot === '표의 값' || slot === 'LOD');
  }, twice = limit => `vec4 c = texture2D(picture, at); if (away < ${limit}) c *= texture2D(picture, at * 3.); gl_FragColor = c;`;
  assert.deepEqual(look(twice('near'), edge), []);
  assert.match(look(twice(edge.toFixed(1)), 0)[0].why, /숫자로 박혀/);
  assert.match(look(twice('near'), edge + 30)[0].why, /이 없습니다/);
  assert.deepEqual(slots(look('gl_FragColor = texture2D(picture, at) * texture2D(picture, at * 3.);', 0)), ['LOD']);
});

test('거리로 갈리는지는 같은 자리를 가까이에서 돌린 것과 견준다', () => {
  const [edge] = fight.ground.lod.m, look = (body, ...spots) => {
    const material = new ShaderMaterial({ uniforms: { picture: { value: noise }, near: { value: edge } }, vertexShader: 'varying vec3 at; varying float away; void main() { at = (modelMatrix * vec4(position, 1.)).xyz; vec4 seen = modelViewMatrix * vec4(position, 1.); away = -seen.z; gl_Position = projectionMatrix * seen; }',
      fragmentShader: `uniform sampler2D picture; uniform float near; varying vec3 at; varying float away; void main() { ${body} }` });
    const lane = (x, z) => { const mesh = named(new Mesh(new PlaneGeometry(2, 2), material), 'Ground'); mesh.position.set(x, 0, z); return mesh; }, plain = named(new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial()), 'Road marks');
    plain.position.set(4, 0, 130);
    const more = spots.map(spot => lane(...spot));
    // 가까운 것은 그림을 읽지 않는 다른 재질이고, 이 재질은 42m 밖에서만 보인다.
    return slots(judge([shot(sceneOf(plain, lane(0, 0), lane(-30, -260), ...more), 150)], { rules: fight, born })).filter(slot => slot === '표의 값' || slot === 'LOD');
  }, one = 'vec4 c = texture2D(picture, at.xy);', more = ' c *= texture2D(picture, at.yz);', end = ' gl_FragColor = c;';
  assert.deepEqual(look(`${one} if (away < near)${more}${end}`), [], '멀리서만 보여도 가까이에서는 더 읽는다');
  assert.deepEqual(look(`${one}${more}${end}`), ['LOD'], '어느 거리에서나 똑같이 읽는다');
  assert.deepEqual(look(`${one} if (away < near)${more} if (at.x > -10.) c *= texture2D(picture, at.xz);${end}`), [], '자리마다 다른 것은 거리로 갈린 것이 아니다');
  assert.deepEqual(look(`${one} if (away < 90.)${more}${end}`), ['표의 값'], '표에 없는 거리에서 갈린다');
  assert.deepEqual(look(`${one} if (at.z > 100.) discard;${more} if (away < near) c *= texture2D(picture, at.xz);${end}`, [-4, 130]), [], '가까이에서 버리는 화소는 잣대가 아니다');
});

test('LOD 재질로 바꿔 보낸 땅은 가운데가 LOD 자리면 가까운 땅의 잣대가 아니다', () => {
  const texture = 'c *= texture2D(picture, at.yz);', paint = body => new ShaderMaterial({ uniforms: { picture: { value: noise } }, vertexShader: 'varying vec3 at; void main() { at = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D picture; varying vec3 at; void main() { vec4 c = texture2D(picture, at.xy); ${body} gl_FragColor = c; }` });
  const lane = (material, z) => { const mesh = named(new Mesh(new PlaneGeometry(20, 20), material), 'Ground'); mesh.position.z = z; return mesh; };
  // 카메라는 150m에 선다. 가까운 재질은 네 번 읽고, 먼 재질은 자리에 따라 두 번이나 세 번 읽는다. 첫 칸은 가운데가 48m라 LOD 자리다.
  const look = far => slots(judge([shot(sceneOf(lane(paint(texture.repeat(3)), 125), lane(far, 102), lane(far, 0)), 150)], { rules: fight, born })).filter(slot => slot === 'LOD');
  assert.deepEqual(look(paint(`${texture} if (at.z < 50.) ${texture}`)), []);
  assert.deepEqual(look(paint(texture.repeat(3))), ['LOD'], '재질이 달라도 가까운 땅만큼 읽으면 잡는다');
});

test('그림자를 그리는 장에서도 끝, 빛의 눈 밖, 빈 드로우콜을 잡는다', () => {
  const sun = new DirectionalLight(), post = new BoxGeometry(1, 6, 1), paint = new MeshBasicMaterial(), lamp = z => { const mesh = named(new Mesh(post.clone(), paint), 'Impostor lamp'); mesh.castShadow = true; mesh.position.z = z; return mesh; };
  sun.position.set(0, 50, 0); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -900, right: 900, top: 900, bottom: -900, far: 100 }).updateProjectionMatrix();
  const look = (...meshes) => slots(judge([shot(sceneOf(sun, sun.target, ...meshes), 150, { sun })], { rules: fight, born })).filter(slot => slot.startsWith('그림자'));
  assert.deepEqual(look(lamp(0)), []);
  assert.deepEqual(look(lamp(-600)), ['그림자의 끝']);
  const empty = lamp(0), wide = lamp(0);
  empty.geometry.setDrawRange(0, 0);
  assert.deepEqual(look(empty), ['그림자의 빈 드로우콜']);
  wide.position.z = 1200; wide.frustumCulled = false;
  assert.ok(look(wide).includes('그림자의 화면 밖'));
});

test('위에서 볼 때의 그림자는 화면과 같은 끝을 지키고, 다리와 철길은 카메라에서 잰 끝을 지킨다', () => {
  const sun = new DirectionalLight(), paint = new MeshBasicMaterial(), high = 1000;
  sun.position.set(0, 50, 0); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -2500, right: 2500, top: 2500, bottom: -2500, far: 100 }).updateProjectionMatrix();
  const look = (name, x) => { const mesh = named(new Mesh(new BoxGeometry(4, 8, 4), paint), name); mesh.castShadow = true; mesh.position.x = x; return slots(judge([shot(sceneOf(sun, sun.target, mesh), high, { rules: walk, above: focus, from: new Vector3(0, high, 1), sun })], { rules: walk, born })).filter(slot => slot.startsWith('그림자')); };
  // 카메라는 벽의 끝(308m)보다 높이 떠 있다. 그 안의 벽은 위에서도 그리므로 그림자도 드리운다.
  for (const [name, { end }] of [['Facade all', walk.wall], ['Distant trees', walk.tree]]) { assert.deepEqual(look(name, 100), [], name); assert.deepEqual(look(name, end.above * 1.3), ['그림자의 끝'], name); }
  for (const name of ['Rail works', 'Bridge decks']) assert.deepEqual(look(name, 100), ['그림자의 끝'], name);
});

test('화면 밖에 있는 것을 보내면 잡는다', () => {
  const lamp = named(new Mesh(new BoxGeometry(1, 6, 1), new MeshBasicMaterial()), 'Impostor lamp');
  lamp.position.set(0, 0, 400);
  assert.deepEqual(slots(judge([shot(sceneOf(lamp), 150)], { rules: fight, born })), []);
  lamp.frustumCulled = false; lamp.position.z = 330;
  assert.ok(slots(judge([shot(sceneOf(lamp), 150)], { rules: fight, born })).includes('화면 밖'));
});

test('능선은 방위 칸이 통째로 화면 밖일 때만 잡는다', () => {
  /** 칸마다 `[왼쪽, 오른쪽]` 까지 100m 폭의 판을 이어 세운 띠. 한 명령으로 보낸다. */
  const wall = (...cells) => {
    const position = [], index = [], start = [], sizes = new Uint32Array(cells.length * steps);
    cells.forEach(([left, right], i) => {
      start.push(index.length);
      for (let x = left; x < right; x += 100) { const at = position.length / 3; position.push(x, 0, -900, x + 100, 0, -900, x, 60, -900, x + 100, 60, -900); index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2); }
      sizes[i * steps] = index.length - start[i];
    });
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(position), 3)).setIndex(index);
    geometry.userData.spans = { count: cells.length, start: Uint32Array.from(start), sizes, boxes: new Float32Array(cells.length * 6) };
    return judge([shot(sceneOf(named(new Mesh(geometry, new MeshBasicMaterial()), 'Far ridges')), 300, { rules: walk })], { rules: walk, born }).filter(({ slot }) => slot === '화면 밖').map(({ why }) => why);
  };
  // 화면은 가운데에서 좌우 970m 까지다. 옆 칸은 서른여섯 판 가운데 하나만 화면에 든다.
  assert.deepEqual(wall([-600, 900], [900, 4500]), []);
  assert.deepEqual(wall([-600, 900], [1100, 2600]), ['300m: 2칸 가운데 화면 밖의 1칸을 보냅니다']);
});

test('그 화면에 없다고 적은 종류를 그리면 잡고, 있어야 하는데 나오지 않은 종류도 잡는다', () => {
  const enemy = named(new Mesh(new BoxGeometry(), new MeshBasicMaterial()), 'Enemy body'), one = shot(sceneOf(enemy), 20, { rules: walk });
  assert.ok(slots(judge([one], { rules: walk, born })).includes('화면'));
  const missing = unseen([shot(sceneOf(enemy), 20)], fight);
  assert.ok(!missing.includes('enemy') && missing.includes('gate') && missing.includes('airship') && !missing.includes('bird'));
});

test('위에서 볼 때는 화면 가운데의 땅에서 잰 끝을 본다', () => {
  const tree = named(new Mesh(new BoxGeometry(4, 8, 4), new MeshBasicMaterial()), 'Distant trees'), look = x => { tree.position.set(x, 0, 0); return slots(judge([shot(sceneOf(tree), 1500, { rules: walk, above: focus, from: new Vector3(0, 3000, 1) })], { rules: walk, born })); };
  assert.deepEqual(look(300), []);
  assert.deepEqual(look(walk.tree.end.above * 1.3), ['끝']);
});

test('구역만 연 지도의 벽과 땅은 그리는 끝까지 구역의 것이고, 그 밖의 것과 멀리 선 모형은 똑같이 잡는다', () => {
  const region = drawRules({ touch: true, alone: true }), paint = new MeshBasicMaterial(), look = (rules, name, z) => { const mesh = named(new Mesh(new BoxGeometry(30, 30, 4), paint), name); mesh.position.z = z; return slots(judge([shot(sceneOf(mesh), 150, { rules })], { rules, born })).filter(slot => slot !== 'LOD'); };
  for (const name of ['Impostor wall', 'Site earth']) { assert.deepEqual(look(region, name, -900), [], name); assert.notDeepEqual(look(walk, name, -900), [], name); assert.ok(look(region, name, -1700).includes('끝'), name); }
  assert.ok(look(region, 'Facade all', -900).includes('임포스터'));
  assert.ok(look(region, 'Impostor lamp', -900).includes('끝'));
});

test('위에서 볼 때의 땅과 물은 보는 곳에서 잰 자리에서 먼 땅과 먼 강으로 바뀌고 먼 땅의 끝에서 멈춘다', () => {
  const look = (name, x, from = new Vector3(0, 1000, 1)) => { const mesh = named(new Mesh(new PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: noise })), name); mesh.position.x = x; return slots(judge([shot(sceneOf(mesh), 1000, { rules: walk, above: focus, from })], { rules: walk, born })); };
  const { impostor, end } = walk.ground, beside = x => new Vector3(x + 1500, 300, 0);
  // 카메라가 땅의 끝(800m)보다 높아도 화면 한가운데의 땅은 조각의 것이다.
  for (const name of ['Site earth', 'GyeonganSurveyWater']) { assert.deepEqual(look(name, 100), [], name); assert.ok(look(name, impostor.above * 1.3, beside(impostor.above * 1.3)).includes('임포스터'), name); }
  for (const name of ['Far ground', 'Far Han River']) { assert.deepEqual(look(name, 1500), [], name); assert.deepEqual(look(name, end.above * 1.3, beside(end.above * 1.3)), ['끝'], name); }
  // 땅에서 볼 때는 전과 같이 카메라에서 잰다.
  assert.ok(slots(judge([shot(sceneOf(named(new Mesh(new BoxGeometry(4, 8, 4), new MeshBasicMaterial()), 'Site earth')), 500, { rules: walk })], { rules: walk, born })).includes('임포스터'));
});

test('가림을 쓰지 않는 종류는 가장 많이 남은 메시의 이름으로 적는다', () => {
  const small = named(new Mesh(new BoxGeometry(), new MeshBasicMaterial()), 'Facade all'), big = named(new Mesh(new SphereGeometry(20, 64, 32), new MeshBasicMaterial()), 'Facade far'), seen = shot(sceneOf(small, big), 100);
  assert.match(judgeCover({ free: seen, shut: seen, asked: 3, hid: 3 }, { rules: fight, born }).find(({ kind }) => kind === 'wall').at, /Facade far/);
});

test('조건표의 모든 종류가 예산의 항목 하나에 든다', () => {
  const ids = new Set(items.flatMap(each => each.ids));
  for (const kind of Object.keys(kinds)) assert.ok(ids.has(itemOf[kind]), kind);
});

const drawn = (root, name, more) => ({ object: named(new Mesh(new BoxGeometry(), new MeshBasicMaterial()), name), material: undefined, ranges: [[0, 36]], instances: 1, step: 'film', root, ...more }), numbers = ({ calls, triangles }) => [calls, triangles], calm = { calls: 1, triangles: 12, again: false, parts: Object.fromEntries(casts.map(name => [name, { calls: 0, triangles: 0 }])), names: new Map() };

test('구간마다 한 장의 평균을 항목으로 나누고, 상한을 넘은 칸과 항목을 모르는 명령을 에러로 적는다', () => {
  const scene = new Scene(), one = tally([drawn(scene, 'Enemies m1 0'), drawn(scene, 'Enemies m1 0', { cast: true }), drawn(scene, 'Far buildings'), drawn(new Scene(), 'Copy', { step: 'gun-camera' }), drawn(scene, 'Fountain')], { scene, born });
  assert.deepEqual(Object.fromEntries(Object.entries(one).map(([item, sum]) => [item, numbers(sum)])), { enemies: [1, 12], far: [1, 12], 'gun-camera': [1, 12], unknown: [1, 12] });
  const heavy = more => ({ walls: { calls: phone.calls + more, triangles: 24 } }), rows = averages([{ phase: '멀리', shadow: calm, sums: heavy(40) }, { phase: '멀리', shadow: calm }, { phase: '멀리', shadow: calm, sums: heavy(20) }, { phase: '가까이', shadow: calm, sums: one }]);
  assert.equal(rows[0].whole.calls, phone.calls + 31);
  const over = overBudget(rows, { touch: true });
  assert.deepEqual(over.map(({ kind, why }) => [kind, why.split(':')[0]]), [['한 장', '멀리'], [items.find(({ ids }) => ids.includes('walls')).name, '멀리'], ['항목을 모르는 명령', '가까이']]);
  assert.match(over.at(-1).at, /Fountain.*made\.js:7/);
  assert.match(tableOf(rows, { touch: true }), new RegExp(`${phone.calls + 31} / 0!`));
});

test('가린 데서만 보이는 재질은 제 항목에 더하고, 표에 한 줄로도 적는다', () => {
  const scene = new Scene(), one = tally([drawn(scene, 'Route line'), drawn(scene, 'Route line', { material: new MeshBasicMaterial({ depthFunc: GreaterDepth }) })], { scene, born });
  assert.deepEqual([numbers(one.floor), numbers(one.through)], [[2, 24], [1, 12]]);
  assert.match(tableOf(averages([{ phase: '멀리', shadow: calm, sums: one }]), { touch: true }), /GreaterDepth\) \|  \| 1 \/ 0 \|/);
});

test('그림자를 넷으로 나누고, 서 있는 것의 그림자를 통째로 다시 그린 장은 따로 견준다', () => {
  const scene = new Scene(), units = new Scene(), cast = (root, name) => drawn(root, name, { cast: true }), moving = [cast(units, 'Player hull'), cast(units, 'Unit shadows m1'), cast(units, 'Unit shadows still m1'), cast(units, 'Salvo smoke')];
  const still = shadowOf([...moving, drawn(scene, 'Facade all')], { scene, born }), again = shadowOf([...moving, cast(scene, 'Facade all'), cast(scene, 'Facade all')], { scene, born });
  assert.deepEqual(casts.map(name => still.parts[name].calls), [0, 2, 1, 1]);
  assert.deepEqual(casts.map(name => again.parts[name].calls), [2, 2, 1, 1]);
  assert.deepEqual([still.again, again.again, numbers(still), numbers(again)], [false, true, [4, 48], [6, 72]]);
  const share = (all, many, each = again) => overBudget(averages(Array.from({ length: all }, (_, i) => ({ phase: '멀리', shadow: i < many ? each : still, sums: {} }))), { touch: true }).map(({ why }) => why);
  assert.deepEqual(share(100, redrawn.share * 100 - 1), []);
  assert.match(share(100, redrawn.share * 100).join(), /100장 가운데/);
  assert.match(share(100, 1, { ...again, calls: redrawn.calls + 1 }).join(), new RegExp(`드로우콜 ${redrawn.calls + 1} \\(상한 ${redrawn.calls}\\)`));
  assert.match(tableOf(averages([{ phase: '멀리', shadow: again, sums: {} }]), { touch: true }), /Facade all.* 2 \|/);
  // 부서진 자리의 네모만 다시 그린 장은 다시 그린 장의 몫과 상한에 들지 않고, 그림자 줄에 든다.
  const square = () => drawn(scene, 'Facade all', { cast: true, patch: true }), patched = shadowOf([...moving, square(), square()], { scene, born }), wide = { ...patched, calls: redrawn.calls + 1 };
  assert.deepEqual([patched.again, patched.patched, again.patched, patched.parts[casts[0]].calls], [false, true, false, 2]);
  assert.equal(shadowOf([square(), cast(scene, 'Facade all')], { scene, born }).again, true);
  assert.deepEqual(share(100, 100, patched), []);
  assert.ok(share(100, 1, wide).every(why => !/다시 그린|100장/.test(why)));
  const [row] = averages([{ phase: '멀리', shadow: wide, sums: {} }, { phase: '멀리', shadow: still, sums: {} }]);
  assert.deepEqual([row.shadow.frames, row.again.frames, row.patched.frames, row.patched.calls], [2, 0, 1, redrawn.calls + 1]);
});

test('그리는 동안 게임이 네모만 그린다고 답하면 명령에 적는다', () => {
  let patching = false;
  const shooter = makeShooter({ patching: () => patching }), scene = new Scene(), camera = new PerspectiveCamera(), renderer = { ...shooter.stand, getContext: () => shooter.gl };
  camera.position.z = 9; camera.updateMatrixWorld();
  scene.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial())); scene.updateMatrixWorld();
  const [whole] = shooter.shoot(renderer, scene, camera);
  patching = true;
  const [square] = shooter.shoot(renderer, scene, camera);
  assert.deepEqual([whole.patch, square.patch], [false, true]);
});

test('소스나 읽은 자료가 한 글자라도 다르면 앞서 본 답을 쓰지 않는다', t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-memo-')), put = (path, text) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), text); };
  t.after(() => rmSync(root, { recursive: true, force: true }));
  put('game-map/src/a.js', 'one'); put('data/tile.json', '1');
  const key = { device: 'phone', part: 'sights', seen: ['tree'] }, answer = { view: { name: '휴대폰 전투', found: [] }, reads: ['data/tile.json', 'data/none.json'] }, keep = () => remember(key, answer, root);
  assert.equal(remembered(key, root), undefined);
  keep();
  assert.deepEqual(remembered(key, root).view, answer.view);
  assert.equal(remembered({ ...key, seen: [] }, root), undefined);
  for (const [path, text] of [['game-map/src/a.js', 'two'], ['game-map/src/new.js', ''], ['data/tile.json', '2'], ['data/none.json', '']]) { put(path, text); assert.equal(remembered(key, root), undefined, path); keep(); assert.ok(remembered(key, root)); }
  assert.notEqual(hashOf(['game-map/src'], root), hashOf(['data'], root));
});

test('메모리가 넉넉할 때만 여러 벌을 함께 연다', () => {
  const mac = (swap, free) => name => name === 'sysctl' ? `total = 7168.00M  used = ${swap}M  free = 1.00M  (encrypted)\n` : `The system has 16 pages\nSystem-wide memory free percentage: ${free}%\n`;
  assert.equal(roomFor(mac('512.00', 60)), 4);
  assert.equal(roomFor(mac('5856.12', 60)), 1);
  assert.equal(roomFor(mac('512.00', 40)), 1);
  assert.equal(roomFor(() => { throw new Error('없음'); }), 1);
});
