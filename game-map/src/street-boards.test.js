// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 간판: 19화소까지 글자, 그 뒤로 바탕색 상자, 끝에서 없음. 무너진 건물의 간판은 상자도 없다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { blank } from './gpu-arrays.js';
import { drawBuildingCover } from './shared/building-cover.js';
import { drawRules, hold, pixelsAt } from './shared/draw-rules.js';
import { signBoards, signKind } from './world-real/letters.js';
import { ownership } from './world-real/geometry.js';
import { makeDetailRange } from './world-real/detail-range.js';
import { groundFloorSteps } from './world-real/ground-floor.js';
import { pixelStep } from './world-real/thin-parts.js';
import { drain } from './world-real/steps.js';

const context = { clearRect() {}, fillRect() {}, fillText() {}, getImageData: (x, y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }) };
/** 아이폰 에어 전투 그림의 세로 화소. */
const height = 663;
/** 길가 상가 넷. 벽의 간판은 4.4m, 돌출 간판은 3.2m 다. */
function street(t, packed = true) {
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  const before = pixelStep.value;
  pixelStep.value = 2 / height;
  t.after(() => { delete globalThis.document; pixelStep.value = before; });
  const buildings = Array.from({ length: 4 }, (_, i) => {
    const x = i * 14 - 28, ring = [[x, 0], [x + 12, 0], [x + 12, 10], [x, 10], [x, 0]];
    return { id: 'b' + i, ring, holes: [], point: [x + 6, 5], baseY: 0, heightM: 14, floors: 4, use: '근린생활시설', shops: [[1, '가게' + i], [2, '이층' + i], [3, '삼층' + i]] };
  });
  const road = { ring: [[-60, -8], [60, -8], [60, -.5], [-60, -.5], [-60, -8]], holes: [], point: [0, -4] };
  const group = new THREE.Group();
  ownership.on = true;
  t.after(() => { ownership.on = false; });
  drain(groundFloorSteps(group, { structures: { buildings }, street: { roadSurfaces: [road], parkingLots: [] }, mobility: { roads: [] } }, () => 0, new Set(), () => false));
  const merged = group.children.find(({ name }) => name === 'Shop signs'), { boards } = merged.geometry.userData, owners = merged.geometry.userData.owners, details = makeDetailRange(group, { packed });
  const eye = new THREE.PerspectiveCamera(44, 2, 1, 5000), signs = group.children.filter(({ name }) => name === 'Shop signs'), cards = group.getObjectsByProperty('isInstancedMesh', true).find(({ name }) => name.startsWith('Impostor '));
  let time = 0;
  const count = () => signs.filter(({ visible }) => visible).reduce((sum, { geometry }) => sum + (packed ? geometry.userData.spans.asleep.reduce((n, off, i) => n + (off ? 0 : geometry.userData.spans.sizes[i * 16]), 0) : geometry.drawRange.count), 0) / 3;
  /** `z` m 앞에서 한 번에 놓거나(20장) `frames` 장을 센 뒤 [글자 삼각형, 상자]를 준다. */
  const stand = (z, frames = 20) => {
    eye.position.set(0, 6, -z); eye.lookAt(0, 6, 0); eye.updateMatrixWorld();
    for (let i = 0; i < frames; i++) details.update(eye, eye.position, eye.position, time += 1 / 30);
    return [count(), cards.visible ? cards.count : 0];
  };
  return { group, boards, owners, merged, signs, cards, eye, stand, rows: boards.rows.length / 20 };
}
test('간판과 돌출 간판이 한 메시이고, 간판마다 바탕색 상자 하나가 도형을 감싼다', t => {
  const { boards: { rows, looks }, merged, rows: many } = street(t), { position } = merged.geometry.attributes, box = new THREE.Box3(), whole = new THREE.Box3(), at = new THREE.Vector3(), place = new THREE.Matrix4();
  let blades = 0, covered = 0;
  for (let i = 0; i < many; i++) {
    const [from, count, long, kind] = rows.subarray(i * 20);
    box.makeEmpty();
    for (let v = from; v < from + count; v++) box.expandByPoint(at.fromBufferAttribute(position, v));
    whole.set(new THREE.Vector3(-.5, -.5, -.5), new THREE.Vector3(.5, .5, .5)).applyMatrix4(place.fromArray(rows, i * 20 + 4));
    assert.ok(whole.clone().expandByScalar(1e-3).containsBox(box), i + '번째 상자가 간판을 다 덮지 않는다');
    assert.ok(whole.getSize(at).sub(box.getSize(new THREE.Vector3())).length() < .12);
    assert.ok(Math.abs(long - Math.max(...box.getSize(at))) < .1);
    assert.ok(looks[kind].length === 1 && kind < signBoards.length);
    blades += count === 12; covered += count;
    assert.ok(place.determinant() > 0, '뒤집힌 상자는 안쪽 면이 보인다');
  }
  assert.ok(blades >= 4 && many > blades * 2);
  assert.equal(covered, position.count, '모든 꼭짓점이 어느 간판엔가 든다');
  assert.equal(looks[signKind('가게0')][0].tone[0], new THREE.Color(signBoards[signKind('가게0')][0]).r);
});

for (const packed of [true, false]) test(`글자는 19화소까지, 바탕색 상자는 끝까지 그린다 (${packed ? '구간' : '칸마다 메시'})`, t => {
  const { stand, eye, rows, boards, signs, cards } = street(t, packed), rule = drawRules({ battle: true }).sign, scale = height * eye.projectionMatrix.elements[5] / 2, longs = Array.from({ length: rows }, (_, i) => boards.rows[i * 20 + 2]);
  assert.equal(stand(30)[1], 0);
  const all = stand(30)[0];
  for (const z of [60, 100, 130, 160, 190, 215]) {
    const [letters, boxes] = stand(z), kept = longs.filter(long => pixelsAt(scale, long, z) >= rule.edges[0].px).length;
    // 한 칸의 간판은 칸에서 가장 가까운 자리까지의 거리로 함께 고른다. 여유 7.5% 안에서 표의 값과 같다.
    const least = longs.filter(long => pixelsAt(scale, long, z) >= rule.edges[0].px * (1 + hold)).length, most = longs.filter(long => pixelsAt(scale, long, Math.max(1, z - 14)) >= rule.edges[0].px * (1 - hold)).length;
    assert.ok(rows - boxes >= least && rows - boxes <= most, `${z}m: 글자 ${rows - boxes}개, 표의 값 ${kept}개`);
    assert.ok(letters <= all && signs.every(mesh => mesh.visible === false || letters > 0), '빈 메시는 보내지 않는다');
  }
  assert.deepEqual(stand(260), [0, 0]);
  // 칸을 돌아온 뒤에도 처음과 같다.
  assert.deepEqual(stand(30), [all, 0]);
  // 넘어가는 동안에는 글자가 남고 상자가 그 위에 점묘로 나타난다.
  stand(118);
  let mixed = 0;
  for (let z = 118; z < 240; z += 3) {
    const [, boxes] = stand(z, 2), { lodDither } = cards.geometry.attributes;
    if (Array.from({ length: boxes }, (_, i) => lodDither.array[i]).some(value => value > 1 && value < 2)) mixed++;
  }
  assert.ok(mixed > 0);
});

test('무너진 건물의 간판은 상자도 없고, 되돌리면 다시 선다. 건물에 가린 칸은 보내지 않는다', t => {
  const { stand, merged, owners, rows, eye } = street(t), { position } = merged.geometry.attributes, [, start, count] = owners[1];
  const [, whole] = stand(215);
  assert.ok(whole > rows / 2);
  const back = blank(position, start * 3, count * 3, true), fewer = stand(215)[1];
  assert.ok(fewer < whole && fewer > 0);
  back();
  assert.equal(stand(215)[1], whole);
  drawBuildingCover(eye, Float64Array.from([0, -200, -60, 200, -60, -40, 90]), 7);
  assert.equal(stand(215)[1], 0);
  drawBuildingCover(eye, new Float64Array(7), 0);
});
