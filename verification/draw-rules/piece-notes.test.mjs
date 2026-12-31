// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 파편의 임포스터가 어느 묶음의 줄인지 적고, 그것으로 두 번 그린 줄을 가린다. 묶음과 임포스터는 게임의 코드가 만든 실제 것이다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test, { afterEach } from 'node:test';
import { drawRules, pixelScale } from '../../game-map/src/shared/draw-rules.js';
import { effects, lens } from '../glsl/battle.mjs';
import { judge, sorted } from './judge.mjs';
import { notePieces, piecePair, rowOf } from './piece-notes.mjs';
import { makeShooter } from './shots.mjs';

const read = url => readFileSync(url, 'utf8'), battle = new URL('../../game-map/src/battle/', import.meta.url);
registerHooks({ load(url, context, next) { const source = notePieces(url, read); return source ? { shortCircuit: true, format: 'module', source } : next(url, context); } });
const { T, view, sprites } = await effects(), { makeBatches } = await import(new URL('batch.js', battle)), { asPiece } = await import(new URL('piece-paint.js', battle));
afterEach(() => view.rest());

const rules = drawRules({ battle: true, touch: true }), born = () => [], height = 663, across = 2.03;
/** 긴 변이 1m인 작은 파편과 4m인 큰 파편. 큰 것은 파편의 재질로 적지 않아 임포스터가 없다. */
const small = () => new T.CylinderGeometry(.1, .1, 1, 6), large = () => new T.CylinderGeometry(2, 2, 4, 12);
function stock() {
  const scene = new T.Scene(), camera = lens(T, [0, 0, 20], [0, 0, 0], 60);
  scene.draw = mesh => scene.add(mesh); camera.layers.enableAll();
  const batches = makeBatches(scene);
  return {
    scene, batches, camera,
    put(geometry, material, z, still = false) { const mesh = new T.Mesh(geometry, material); mesh.position.set(across, 0, z); mesh.userData.still = still; batches.add(mesh); return mesh; },
    named: name => scene.children.filter(mesh => mesh.name === name),
    /** 한 장을 찍는다. `between` 은 명령을 모은 뒤, 낱개로 가르기 전에 한다. */
    shot(between = () => {}) {
      const shooter = makeShooter(), renderer = { ...shooter.stand, getContext: () => shooter.gl, getRenderTarget: () => ({ height }) };
      view.look(camera, height); sprites.sync(camera); scene.updateMatrixWorld();
      const draws = shooter.shoot(renderer, scene, camera);
      between();
      const seen = sorted(draws, { camera, height, rules, born, scene, renderer });
      assert.deepEqual(seen.broken, []);
      return { name: '한 장', camera, height, focus: new T.Vector3(), ...seen };
    },
  };
}
const spriteMaker = object => object === sprites.mesh ? ['game-map/src/battle/sprites.js:111'] : born(object);
const twice = (shot, maker = born) => judge([shot], { rules, born: maker }).filter(({ slot }) => slot === '두 번 그림').map(({ why }) => why);
const late = shot => judge([shot], { rules, born }).filter(({ kind, slot }) => kind === 'blast' && slot === '임포스터');

function spriteAt(scene, z) {
  const sprite = sprites.create();
  sprites.add(sprite, false);
  sprites.start(sprite, null, 0xffffff, 1, false);
  sprite.position.set(across, 0, z);
  sprite.scale.setScalar(.25);
  scene.add(sprites.mesh);
  return () => { scene.remove(sprites.mesh); sprites.remove(sprite); };
}
/** 작은 파편은 임포스터로, 큰 파편은 모형으로 같은 자리에 선 장면. */
function pair() {
  const made = stock(), tiny = [small(), new T.MeshBasicMaterial()], big = [large(), new T.MeshBasicMaterial()];
  asPiece(tiny[1], tiny[0]);
  made.batches.reserve(...tiny, 4, false, false, 0); made.batches.reserve(...big, 4, false, false, 0); made.batches.standPieces();
  made.put(...tiny, -60.03); made.put(...big, -60.03); made.batches.sync();
  const [stand] = made.named('Impostor blast'), [page, other] = made.named('Battle batch');
  return { ...made, stand, page, other };
}

test('가운데가 겹쳐도 임포스터와 모형이 서로 다른 묶음의 줄이면 두 번 그린 것이 아니다', () => {
  const { shot, stand, page, other } = pair(), seen = shot(), { pieces } = seen.rows.get('blast');
  assert.deepEqual([stand.count, other.count, other.stand], [1, 1, undefined]);
  assert.deepEqual(pieces.map(piece => piece.stand).sort(), [false, true]);
  const [card, model] = [true, false].map(stood => pieces.find(piece => piece.stand === stood));
  assert.ok(card.at.distanceTo(model.at) < .01);
  assert.equal(card.from.page, page); assert.equal(card.from.index, 0); assert.equal(card.from.stood, true);
  assert.equal(model.from.page, other); assert.equal(model.from.index, 0);
  assert.deepEqual(twice(seen), []);
});

test('한쪽이라도 주인을 모르면 자리와 크기로 보아 잡는다', () => {
  const changed = pair();
  assert.equal(twice(changed.shot(() => { changed.page.instanceMatrix.array[12] += 1; })).length, 1, '줄을 모은 뒤에 원래 줄이 바뀌었다');
  const left = pair();
  assert.equal(twice(left.shot(() => { left.page.stand = undefined; })).length, 1, '줄을 모은 뒤에 묶음이 넘어갔다');
  // 게임의 묶음이 만들지 않은 모형은 이름이 같아도 주인을 모른다.
  const { scene, shot, other } = pair(), alien = new T.InstancedMesh(other.geometry, other.material, 1);
  alien.name = 'Battle batch'; alien.setMatrixAt(0, new T.Matrix4().makeTranslation(across, 0, -60.03)); other.visible = false; scene.add(alien);
  assert.equal(twice(shot()).length, 1);
});

test('다른 묶음의 줄이어도 도형과 행렬이 똑같으면 한 물건을 두 번 놓은 것으로 잡는다', () => {
  const { batches, put, shot } = stock(), geometry = small(), paints = [new T.MeshBasicMaterial(), new T.MeshBasicMaterial()];
  asPiece(paints[0], geometry);
  for (const paint of paints) batches.reserve(geometry, paint, 4, false, false, 0);
  batches.standPieces();
  for (const paint of paints) put(geometry, paint, -60.03);
  batches.sync();
  assert.equal(twice(shot()).length, 1);
});

test('따로 등록한 Sprite가 모형 자리에 겹치면 Sprite의 출처로 구분한다', () => {
  const { scene, shot } = pair(), remove = spriteAt(scene, -60.03);
  try {
    const seen = shot(), { pieces } = seen.rows.get('blast');
    const model = pieces.find(piece => !piece.stand && piece.from), sprite = pieces.find(piece => piece.object === sprites.mesh && piece.stand);
    // 셰이더 표본의 중심 차이를 빼고 두 그림이 같은 자리에 서는 경우를 고정한다.
    sprite.at.copy(model.at);
    assert.equal(twice(seen).length, 1, '출처를 잃으면 자리로 견준다');
    assert.deepEqual(twice(seen, spriteMaker), []);
  } finally { remove(); }
});

test('한 줄을 모형과 임포스터로 함께 보내면 자리와 크기가 다르고 표본에서 빠져도 잡는다', () => {
  const { scene, batches, put, shot, named } = stock(), geometry = small(), material = new T.MeshBasicMaterial();
  asPiece(material, geometry);
  batches.reserve(geometry, material, 256, false, false, 0); batches.standPieces();
  put(geometry, material, 10);
  for (let i = 0; i < 200; i++) put(geometry, material, -60.03 - i);
  batches.sync();
  const [model] = named('Battle batch'), [stand] = named('Impostor blast'), { onBeforeRender: before } = model;
  const right = shot();
  assert.deepEqual([model.count, stand.count, right.doubled.length], [1, 200, 0]);
  assert.deepEqual(twice(right), []);
  // 모형이 임포스터로 옮긴 첫 줄까지 보낸다. 옮긴 상자는 크기와 자리를 바꾼다.
  model.onBeforeRender = function (...given) { before.apply(this, given); this.count = 2; };
  const { array } = stand.instanceMatrix, remove = spriteAt(scene, -60.03);
  try {
    const wrong = shot(() => { for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) array[k] *= 3; array[12] += 9; }), { pieces } = wrong.rows.get('blast');
    assert.ok(pieces.some(piece => piece.object === sprites.mesh && piece.stand));
    assert.equal(pieces.some(({ from }) => from?.stood && from.index === 1), false, '겹친 줄은 셰이더를 돌려 본 표본에 없다');
    assert.deepEqual(wrong.doubled.map(({ kind, draw, count }) => [kind, draw.object, count]), [['blast', model, 1]]);
    assert.deepEqual(twice(wrong, spriteMaker), ['한 장: 같은 파편의 줄 1개를 모형과 임포스터로 함께 보냅니다']);
  } finally { remove(); }
});

test('파편의 모형과 임포스터는 원래 행을 16화소 문턱과 견주어 가른다', () => {
  const { batches, camera, put, shot, named } = stock(), geometry = small(), material = new T.MeshBasicMaterial();
  const limit = rules.blast.impostor.px, scale = pixelScale(camera, height);
  const at = pixels => camera.position.z - Math.sqrt((scale / pixels) ** 2 - across ** 2);
  asPiece(material, geometry);
  batches.reserve(geometry, material, 4, false, false, 0); batches.standPieces();
  put(geometry, material, at(limit + .2)); put(geometry, material, at(limit - .2)); batches.sync();
  const [model] = named('Battle batch'), [stand] = named('Impostor blast');

  const right = shot(), [near] = right.rows.get('blast').pieces.filter(piece => piece.object === model);
  assert.deepEqual([model.count, stand.count], [1, 1]);
  assert.ok(Math.abs(near.blastSize.pixels - (limit + .2)) < .001);
  assert.ok(Math.abs(near.blastSize.metres - scale / (limit + .2)) < .001);
  // 정점 표본이 임포스터로 분류한 자리에서도 실제 모형 행의 치수를 쓴다.
  near.stage = rules.blast.picture;
  assert.deepEqual(late(right), []);
  near.blastSize.pixels = limit;
  assert.deepEqual(late(right), [], '정확히 16화소인 행은 모형 자리에 든다');

  const before = model.onBeforeRender;
  model.onBeforeRender = function (...given) { before.apply(this, given); this.count = 2; };
  const wrong = shot(), far = wrong.rows.get('blast').pieces.find(piece => piece.object === model && piece.line === 1);
  assert.ok(Math.abs(far.blastSize.pixels - (limit - .2)) < .001);
  far.stage = rules.blast.picture - 1;
  assert.equal(late(wrong).length, 1, '16화소 미만인 모형 제출은 정점 표본의 단계와 상관없이 잡는다');
});

test('여분 묶음을 돌려주고 다른 도형이 빌려 가면 앞의 주인을 답하지 않는다', () => {
  const { batches, put, shot, named } = stock(), kinds = [0, 1].map(() => [small(), new T.MeshBasicMaterial()]);
  for (const [geometry, material] of kinds) { asPiece(material, geometry); batches.reserve(geometry, material, 0, false, false, 600, 256); }
  batches.preparePages(1); batches.standPieces();
  const [first, second] = named('Impostor blast'), fill = kind => Array.from({ length: 300 }, (_, i) => put(...kind, -60.03 - i * .5, true)), owners = stand => new Set(Array.from({ length: stand.count }, (_, i) => rowOf(stand, i)?.page));
  const roots = fill(kinds[0]);
  batches.sync(); shot();
  assert.equal(first.count, 300);
  const [own, page] = owners(first);
  assert.ok(own && page && own !== page); assert.equal(owners(first).size, 2);
  assert.equal(new Set(Array.from({ length: 300 }, (_, i) => { const { page: from, index } = rowOf(first, i); return from.uuid + index; })).size, 300);
  // 뒤의 44개를 치우면 여분을 돌려준다. 다시 모으기 전에는 그 줄의 주인을 모른다.
  for (const root of roots.slice(256)) batches.remove(root);
  batches.sync();
  assert.equal(page.stand, undefined); assert.equal(rowOf(first, 299), undefined);
  fill(kinds[1]); batches.sync();
  assert.equal(rowOf(first, 299), undefined, '다른 도형이 빌려 갔다');
  const seen = shot();
  assert.deepEqual([first.count, second.count], [256, 300]);
  assert.deepEqual([...owners(first)], [own]); assert.ok(owners(second).has(page)); assert.equal(owners(second).size, 2);
  assert.deepEqual(seen.doubled, []);
});

test('게임의 글에서 적을 곳을 하나씩 찾고, 없거나 여럿이면 멈춘다', () => {
  const urls = ['batch.js', 'piece-stand.js'].map(name => new URL(name, battle).href), [batch, stand] = urls.map(url => notePieces(url, read)), live = read(new URL('./live.mjs', import.meta.url));
  assert.match(batch, /mesh\.name = 'Battle batch'; globalThis\.__pieceBatch\(mesh\);/);
  // 적은 것을 비우는 곳은 줄을 모으기 전이고, 적는 곳은 줄을 옮기는 되풀이 안이다.
  const places = ['function gather() {', '__pieceGather(mesh)', 'for (const page of pages) if (fresh(page))', '__pieceRow(mesh, page, i / 16)', 'mesh.count = to / 16;'].map(text => stand.indexOf(text));
  assert.ok(places.every((at, i) => at > (places[i - 1] ?? -1)), places.join());
  for (const url of urls) { assert.throws(() => notePieces(url, () => ''), /하나로 정하지 못했습니다/); assert.throws(() => notePieces(url, own => read(own) + read(own)), /하나로 정하지 못했습니다/); }
  assert.equal(notePieces(new URL('moving-rows.js', battle).href, read), undefined);
  // 장면 검사는 두 파일을 이 함수로 바꾼 뒤, 원래 물체를 찾는 줄을 더한다.
  assert.ok(live.includes(String.raw`if (/\/battle\/(batch|piece-stand)\.js$/.test(url)) return change(notePieces(url, `));
  assert.ok(batch.includes('if (mesh.isMesh) parts.push('));
});

test('dust.js 먼지 효과는 Battle batch의 임포스터로 세지 않고 같은 줄 임포스터는 그대로 잡는다', () => {
  const { shot, page, other, stand } = pair();
  shot();
  const geometry = new T.InstancedBufferGeometry();
  for (const name of ['from', 'go', 'look', 'tint']) geometry.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(4), 4));
  const material = new T.ShaderMaterial(), dustMesh = new T.Mesh(geometry, material);
  const dustMaker = object => object === dustMesh ? ['game-map/src/battle/dust.js:94'] : [];
  const model = { object: other, from: rowOf(other, 0) };
  const dustCard = { object: dustMesh, material, from: null, owner: { effect: 'dust' } };
  assert.equal(piecePair('blast', model, dustCard, dustMaker), false);
  assert.equal(piecePair('blast', model, { object: dustMesh, material, from: null }, dustMaker), false);
  // 실제 piece-stand 임포스터의 같은 묶음·같은 줄은 출처가 dust.js여도 중복으로 잡는다.
  const cardFrom = rowOf(stand, 0);
  assert.equal(piecePair('blast', { object: page, from: { ...cardFrom, stood: false } }, { object: stand, material: stand.material, from: cardFrom }, dustMaker), true);
});
