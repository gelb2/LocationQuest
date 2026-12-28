// 정본: [무너진 조각의 묶음](../../design/RENDERING-STRATEGY-CANON.md#무너진-조각의-묶음)
// 서 있는 벽과 거기서 떼어 낸 조각이 셰이더 하나를 함께 쓰면서, 저마다 제 자리의 값을 읽는지 진짜 three.js 로 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { depthOf, groups, pieceBatches, poseTable } from './battle/cut-batch.js';
import { patchMaterial } from './world-real/lod.js';
import { sharedSeats, sharesSeat } from './world-real/piece-seat.js';
import { edgeOf, staged, stagesOf } from './world-real/stage-paint.js';
import { farColour } from './world-real/wall-far.js';

const seats = sharedSeats(), wall = () => staged(new T.MeshStandardMaterial(), 'wall', farColour());
const cover = material => { patchMaterial(material, 'battle-cover', shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (gl_FragCoord.x < 0.) discard;'); }); return material; };
/** 지도처럼 조각과 함께 쓰게 한 뒤 옅어지는 처리를 붙인 벽. */
const shared = () => { const material = wall(); seats.share([material]); return cover(material); };
/** 조각의 도형에만 칸 번호가 있다. */
function box(piece) {
  const shape = new T.BoxGeometry();
  if (piece) shape.setAttribute('pieceSlot', new T.BufferAttribute(new Float32Array(shape.attributes.position.count), 1));
  return shape;
}
/** `source` 의 조각을 그릴 재질. 게임의 묶음이 만든다. */
function pieceOf(source, table = poseTable(1)) {
  const bank = { geometry: box(true), slots: [undefined], pools: [], first: 0, spans: {}, index: 0, kind: 'flat' };
  return pieceBatches({ flat: bank }, [[[source], groups.ruin, ['flat']]], table).samples.find(({ material }) => !material.isMeshDepthMaterial).material;
}
const stage = (level, cut) => material => { const set = stagesOf(material); set.refresh(1); return set.pick(level, cut); };
const forms = { 가까움: material => material, LOD: stage(1, false), 임포스터: stage(2, false), '옅어지는 LOD': stage(1, true), '옅어지는 임포스터': stage(2, true), '원에 걸친 칸': material => edgeOf(material, 1) };
/** 차례대로 그린다. 드로우콜마다 `usePiece` 의 값과 셰이더의 수를 준다. */
function film(t, list) {
  const gl = makeGl(), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 2, .5, 500), seen = [];
  t.after(() => renderer.dispose());
  let held;
  camera.position.z = 20;
  list.forEach((mesh, i) => { mesh.renderOrder = i; });
  scene.add(new T.DirectionalLight(), ...list);
  gl.log = { push(line) { const at = line.match(/^uniform\w+\(#\d+:usePiece,(.*)\)$/); if (at) held = /true|1/.test(at[1]); else if (/^draw(Elements|Arrays)/.test(line)) seen.push(held); } };
  const draw = () => { renderer.render(scene, camera); return renderer.info.programs.length; };
  return { count: draw(), draw, seen };
}
const written = (material, more = {}) => { const { vertexShader, fragmentShader } = T.ShaderLib.standard, shader = { uniforms: {}, vertexShader, fragmentShader, ...more }; material.onBeforeCompile(shader); return shader; };

test('서 있는 벽과 조각은 단계마다 셰이더 하나를 쓰고, 번갈아 그려도 저마다 제 값을 읽는다', t => {
  for (const [name, form] of Object.entries(forms)) {
    const make = source => { const stands = form(source), falls = form(pieceOf(source)); return [[false, stands], [true, falls], [false, stands], [true, falls]].map(([piece, material]) => new T.Mesh(box(piece), material)); };
    const { count, draw, seen } = film(t, make(shared()));
    assert.equal(count, 1, name);
    assert.equal(draw(), 1, name);
    assert.deepEqual(seen, [false, true, false, true, false, true, false, true], name);
    assert.equal(film(t, make(cover(wall()))).count, 2, `${name}: 함께 쓰게 하지 않은 재질은 원래처럼 가른다`);
  }
});

test('함께 쓰는 두 재질은 글과 열쇠가 같고, 값의 자리와 표는 따로 쥔다', () => {
  const table = poseTable(2), source = shared(), piece = pieceOf(source, table), [stands, falls] = [source, piece].map(material => written(material));
  assert.equal(piece.customProgramCacheKey(), source.customProgramCacheKey());
  assert.deepEqual([falls.vertexShader, falls.fragmentShader], [stands.vertexShader, stands.fragmentShader]);
  assert.deepEqual([stands.uniforms.usePiece.value, falls.uniforms.usePiece.value], [false, true]);
  assert.equal(falls.uniforms.piecePose, table.uniform);
  assert.notEqual(stands.uniforms.piecePose, falls.uniforms.piecePose);
  const { value: blank } = stands.uniforms.piecePose, { value: pose } = table.uniform, shape = each => [each.format, each.type, each.minFilter, each.magFilter, each.generateMipmaps];
  assert.deepEqual(shape(blank), shape(pose));
  assert.deepEqual([blank.minFilter, blank.generateMipmaps], [T.NearestFilter, false]);
  // 조각의 표를 새로 올려도 서 있는 벽의 표는 그대로다.
  table.write(1, new T.Matrix4().makeTranslation(3, 4, 5).elements); table.send();
  assert.notEqual(falls.uniforms.piecePose.value, pose);
  assert.equal(stands.uniforms.piecePose.value, blank);
  const others = [shared(), shared()].map(material => written(material).uniforms);
  assert.notEqual(others[0].usePiece, others[1].usePiece);
  assert.notEqual(others[0].piecePose, others[1].piecePose);
});

test('서 있는 벽은 three.js 의 행렬을 옮기기만 하고, 칸 번호와 표를 읽기 전에 돌아간다', () => {
  const { vertexShader: text, fragmentShader } = written(shared()), body = text.slice(text.indexOf('void takePiece() {'), text.indexOf('#define modelMatrix'));
  assert.match(body, /^void takePiece\(\) \{\s*if \(!usePiece\) \{ pieceModel = modelMatrix; pieceView = modelViewMatrix; pieceNormal = normalMatrix; return; \}/);
  assert.ok(body.indexOf('return;') < body.indexOf('int(pieceSlot)') && body.indexOf('return;') < body.indexOf('texelFetch'));
  assert.equal(text.match(/takePiece\(\);/g).length, 1);
  assert.equal(fragmentShader, written(cover(wall())).fragmentShader, '화소의 글은 그대로다');
});

test('여럿을 한 번에 그리는 메시, 뼈대, 깊이 재질, 함께 쓰게 하지 않은 재질의 글은 그대로다', t => {
  const plain = written(cover(wall()));
  for (const kind of ['instancing', 'batching', 'skinning']) {
    const { vertexShader, uniforms } = written(shared(), { [kind]: true });
    assert.equal(vertexShader, plain.vertexShader, kind);
    assert.deepEqual(Object.keys(uniforms), Object.keys(plain.uniforms), kind);
  }
  assert.doesNotMatch(plain.vertexShader, /takePiece|usePiece/);
  const depth = depthOf(poseTable(1)), shader = written(depth);
  assert.ok(shader.vertexShader.includes('takePiece();') && !shader.vertexShader.includes('usePiece'));
  assert.equal(depth.customProgramCacheKey(), 'piece-depth');
  const old = pieceOf(cover(wall()));
  assert.match(old.customProgramCacheKey(), /\|piece$/);
  assert.doesNotMatch(written(old).vertexShader, /usePiece/);
  // three.js 가 인스턴스인지를 처리에 알려 주지 않게 되면 여기서 드러난다.
  const crowd = new T.InstancedMesh(box(false), shared(), 2);
  let told;
  const { onBeforeCompile } = crowd.material;
  crowd.material.onBeforeCompile = (shader, renderer) => { onBeforeCompile.call(crowd.material, shader, renderer); told = [shader.instancing, shader.vertexShader.includes('takePiece')]; };
  film(t, [crowd]);
  assert.deepEqual(told, [true, false]);
});

test('같은 재질을 두 번 맡겨도 한 번만 고치고, 지도를 닫으면 빈 표를 돌려준다', () => {
  const own = sharedSeats(), material = wall();
  own.share([material, material, undefined]);
  const key = material.customProgramCacheKey();
  own.share([material]);
  assert.equal(material.customProgramCacheKey(), key);
  assert.ok(sharesSeat(material) && !sharesSeat(wall()));
  const { vertexShader, uniforms } = written(material);
  assert.equal(vertexShader.match(/takePiece\(\);/g).length, 1);
  let gone = 0;
  uniforms.piecePose.value.addEventListener('dispose', () => { gone++; });
  own.dispose();
  assert.equal(gone, 1);
});
