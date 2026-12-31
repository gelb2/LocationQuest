// 정본: [카메라와 화면](../../design/BATTLE-CANON.md#카메라와-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { cameraOcclusion } from './world-real/occlusion.js';
import { useFirstVertex } from './webgl-resources.js';
import { twin } from './render/merge.js';
import { limitReach } from './world-real/draw-reach.js';
import { snowOn } from './world-real/season.js';

test('면 전체에 같은 값을 보내는 지도는 지원할 때 첫 정점에서 그 값을 읽는다', () => {
  const modes = [];
  const setting = {
    FIRST_VERTEX_CONVENTION_WEBGL: 0x8e4d,
    provokingVertexWEBGL(mode) { assert.equal(this, setting); modes.push(mode); },
  };
  const context = extension => ({
    getExtension(key) { assert.equal(key, 'WEBGL_provoking_vertex'); return extension; },
  });
  useFirstVertex(context(null));
  assert.deepEqual(modes, []);
  useFirstVertex(context(setting));
  assert.deepEqual(modes, [0x8e4d]);
});

test('시야에 걸린 건물은 모든 면이 옅어지고 잠깐 시야를 벗어나도 깜박이지 않는다', () => {
  const roofMaterial = new MeshStandardMaterial(), tile = {};
  const cover = cameraOcclusion(undefined, new Set([roofMaterial]));
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(18), 3));
  geometry.userData.owners = [['roof', 0, 3], ['beside', 3, 3]];
  const mesh = new Mesh(geometry, roofMaterial);
  cover.add(mesh, false, tile);
  const roof = tile.coverOwners.get('roof'), other = tile.coverOwners.get('beside');
  assert.deepEqual([...geometry.attributes.coverOwner.array], [roof, roof, roof, other, other, other]);

  const shader = { uniforms: {}, vertexShader: '#include <worldpos_vertex>', fragmentShader: '#include <alphatest_fragment>' };
  mesh.material.onBeforeCompile(shader);
  const opacity = shader.uniforms.coverBuildings.value.image.data;
  const camera = { position: new Vector3(0, 15, 0) }, tank = new Vector3(0, 0, 32);
  const house = (id, x) => ({ tile, id, state: 'intact', baseY: 0, h: 13, holes: [],
    ring: [[x - 2, 0], [x + 2, 0], [x + 2, 11], [x - 2, 11], [x - 2, 0]] });
  const houses = [{ isDeck: true }, house('roof', 0), house('beside', 11)], cell = () => houses;
  cover.frame(camera, tank, 1, tank, cell);
  // 다 걷힌 건물은 한 화소도 남지 않는다. 화면의 점무늬 값은 언제나 1보다 작다.
  assert.equal(opacity[roof], 255);
  const lifted = shader.vertexShader.match(/if \(coverWhole > \.999 && coverOn[^;]*gl_Position = [^;]*;/);
  assert.ok(lifted, '다 걷힌 건물의 삼각형을 화면 밖으로 보낸다');
  assert.match(lifted[0], /cameraPosition - coverNow/, '비침과 그림자처럼 다른 자리에서 그리는 그림은 건물을 그대로 그린다');
  assert.equal(opacity[other], 0);
  const level = opacity[roof];
  houses.length = 0;
  cover.frame(camera, tank, 1.08, tank, cell);
  assert.equal(opacity[roof], level);
  cover.frame(camera, tank, 1.18, tank, cell);
  assert(opacity[roof] > 0 && opacity[roof] < level);
  cover.frame(camera, tank, 1.42, tank, cell);
  assert.equal(opacity[roof], 0);

  cover.release(tile);
  cover.dispose();
  geometry.dispose();
  mesh.material.dispose();
});

test('미리 준비하는 재질에는 가림 처리가 한 번만 붙고, 외벽 재질의 사본에도 겹치지 않는다', () => {
  const facade = new MeshStandardMaterial(), trims = new MeshStandardMaterial();
  const cover = cameraOcclusion(undefined, new Set([facade])), shard = twin(facade);
  // 가림 처리 뒤에 거리·눈 처리가 덧붙은 원본에서 뜬 사본. 이름이 가림 처리로 끝나지 않는다.
  limitReach(new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(9), 3)), facade));
  const reached = twin(facade), snowy = twin(snowOn(twin(facade)));
  cover.prepare([trims, shard, reached, snowy, trims]);
  const key = trims.customProgramCacheKey();
  cover.add(new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(9), 3)), trims), true, {}, 'house');
  assert.equal(trims.customProgramCacheKey(), key);
  for (const material of [facade, trims, shard, reached, snowy]) {
    const shader = { uniforms: {}, vertexShader: '#include <worldpos_vertex>', fragmentShader: '#include <alphatest_fragment>' };
    material.onBeforeCompile(shader);
    assert.equal(shader.vertexShader.split('attribute float coverOwner').length, 2);
    assert.equal(shader.fragmentShader.split('uniform bool coverOn').length, 2);
  }
  cover.dispose();
});

test('한 묶음을 나눈 조각들은 건물 번호표를 한 벌만 쓴다', () => {
  const material = new MeshStandardMaterial(), tile = {}, cover = cameraOcclusion(undefined, new Set([material]));
  const position = new Float32BufferAttribute(new Float32Array(18), 3), owners = [['a', 0, 3], ['b', 3, 3]];
  const piece = at => { const geometry = new BufferGeometry().setAttribute('position', at); geometry.userData.owners = owners; return new Mesh(geometry, material); };
  const one = piece(position), two = piece(position), other = piece(position.clone());
  for (const mesh of [one, two, other]) cover.add(mesh, false, tile);
  assert.equal(one.geometry.attributes.coverOwner, two.geometry.attributes.coverOwner);
  assert.notEqual(one.geometry.attributes.coverOwner, other.geometry.attributes.coverOwner, '버텍스가 다르면 번호표도 따로다');
  assert.deepEqual([...two.geometry.attributes.coverOwner.array], [...'aaabbb'].map(id => tile.coverOwners.get(id)));
  cover.dispose();
});

test('건물 번호표를 만드는 동안 나누어 적어 두면 붙일 때 다시 적지 않는다', () => {
  const material = new MeshStandardMaterial(), plain = new MeshStandardMaterial(), tile = {}, cover = cameraOcclusion(undefined, new Set([material])), count = 2000;
  const built = (made, name = '') => {
    const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(count * 9), 3));
    geometry.userData.owners = Array.from({ length: count }, (_, i) => ['집' + (i >> 1), i * 3, 3]);
    return Object.assign(new Mesh(geometry, made), { name });
  };
  const root = new Group(), walls = built(material), posts = built(plain, 'Shelter glass'), known = built(plain);
  known.userData.house = '한 채';
  root.add(walls, posts, known);
  let rests = 0;
  for (const _ of cover.ownSteps(root, tile)) rests++;
  assert.ok(rests >= 8, `${count * 2}구간을 ${rests}번 쉬며 적었다`);
  assert.equal(posts.geometry.attributes.coverOwner, undefined, '가리개가 아닌 것에는 붙이지 않는다');
  const { coverOwner } = walls.geometry.attributes, kept = [...coverOwner.array];
  assert.deepEqual(kept, Array.from({ length: count * 3 }, (_, i) => tile.coverOwners.get('집' + (Math.floor(i / 3) >> 1))));
  cover.add(root, false, tile);
  assert.equal(walls.geometry.attributes.coverOwner, coverOwner);
  assert.deepEqual([...coverOwner.array], kept);
  assert.deepEqual([...known.geometry.attributes.coverOwner.array], kept);
  // 나누어 적지 않고 붙인 것도 같은 번호표를 갖는다.
  const late = built(material);
  cover.add(late, false, tile);
  assert.deepEqual([...late.geometry.attributes.coverOwner.array], kept);
  cover.dispose();
});
