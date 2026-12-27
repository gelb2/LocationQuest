// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
import assert from 'node:assert/strict';
import test from 'node:test';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { propModels, makeRoofProps, roofLists, skylineClear } from './world-real/roof-props.js';
import { solidOf } from './world-real/prop-cells.js';
import { drawRules, fadeSeconds, hold } from './shared/draw-rules.js';

const { roofRoom, roofPiece } = drawRules({ battle: true });
/** 눈에서 `z` m 앞에 계단실 하나와 물탱크 하나를 세운다. 눈은 물건의 가운데 높이에 둔다. */
function scene() {
  let time = 100;
  const props = makeRoofProps(undefined, { now: () => time }), camera = new PerspectiveCamera(44, 2, .5, 3000), lists = roofLists();
  lists.stair.push(0, -1.2, 0, 0, 1, 1, 0);
  for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
  props.add('tile', [0, 0], lists);
  const mesh = name => props.group.children.find(each => name === 'box' ? each.name.startsWith('Impostor') : each.name.endsWith(' ' + name));
  return {
    props, mesh, wait(seconds) { time += seconds; },
    look(z, turn = 0) { camera.position.set(0, 0, z); camera.rotation.set(0, turn, 0); camera.updateMatrixWorld(); props.update(camera, camera.position, true); return props.counts(); },
    dither: name => [...mesh(name).geometry.attributes.lodDither.array.subarray(0, props.counts()[name])],
  };
}

test('LOD 거리 밖은 상자 하나로, 끝 밖은 그리지 않고, 들고 나는 자리에 7.5% 여유가 있다', () => {
  const { look, wait, props } = scene(), lod = roofRoom.impostor.m, end = roofRoom.end.m;
  let at = lod * (1 - hold) - 6;
  /** 달려온 것처럼 10m씩 옮기고 점묘가 끝난 뒤의 수를 돌려준다. */
  const settled = to => {
    while (at !== to) { at += Math.max(-10, Math.min(10, to - at)); look(at); wait(1); look(at); }
    const { stair, box } = look(at);
    return [stair, box];
  };
  look(at);
  assert.deepEqual(settled(at), [1, 0]);
  assert.deepEqual(settled(lod * (1 + hold) - 1), [1, 0], '여유 안에서는 모형 그대로다');
  assert.deepEqual(settled(lod * (1 + hold) + 6), [0, 1]);
  assert.deepEqual(settled(lod * (1 - hold) + 1), [0, 1], '돌아올 때도 여유를 둔다');
  assert.deepEqual(settled(end * (1 + hold) - 1), [0, 1]);
  assert.deepEqual(settled(end * (1 + hold) + 6), [0, 0]);
  assert.deepEqual(settled(end * (1 - hold) + 1), [0, 0]);
  props.dispose();
});

test('바뀌는 0.25초 동안 모형과 상자가 서로 반대 화소를 그리고, 끝나면 하나만 남는다', () => {
  const { look, wait, dither, props, mesh } = scene(), lod = roofRoom.impostor.m;
  look(lod + 4);
  look(lod - 9);
  const before = look(lod + 10);
  assert.deepEqual([before.stair, before.box], [1, 1]);
  for (const part of [.2, .5, .9]) {
    wait(fadeSeconds * part - (props.done ?? 0));
    props.done = fadeSeconds * part;
    look(lod + 10);
    const [out] = dither('stair'), [into] = dither('box');
    assert.ok(Math.abs(into - 1 - part) < 1e-6 && Math.abs(out + 1 + part) < 1e-6, `${part}: ${into} ${out}`);
  }
  wait(fadeSeconds);
  const after = look(lod + 10);
  assert.deepEqual([after.stair, after.box, mesh('stair').visible], [0, 1, false]);
  assert.deepEqual(dither('box'), [0]);
  props.dispose();
});

test('화면 밖에서 들어오는 것은 점묘 없이 바로 서고, 화면 밖으로 나가면 채우지 않는다', () => {
  const { look, dither, props } = scene();
  const total = turn => Object.values(look(60, turn)).reduce((a, b) => a + b, 0);
  assert.equal(total(Math.PI), 0);
  assert.equal(total(0), 1);
  assert.deepEqual(dither('stair'), [0]);
  assert.equal(total(1.2), 0);
  props.dispose();
});

test('먼 옥상 상자가 비켜 주는 거리 안의 계단실은 묶음이 늘 그린다', () => {
  const { look, props } = scene(), [room, piece] = skylineClear(true);
  assert.ok(room < roofRoom.end.m && piece < roofPiece.end.m && piece < room);
  // 어느 쪽에서 오든, 비켜 주는 거리에 든 순간에는 이미 담겨 있다. 합친 상자의 가운데는 4m까지 옮겨 있다.
  for (const z of [900, room + 3.9, 900, room]) { const counts = look(z); if (z < 900) assert.equal(counts.stair + counts.box, 1, `${z}m`); }
  props.dispose();
});

test('상자는 모형과 같은 자리에 같은 크기로 서고, 색은 모형의 면을 섞은 색이다', () => {
  const { look, mesh, props } = scene();
  look(180);
  const box = mesh('box'), m = box.instanceMatrix.array, made = propModels.stair(), { size, middle, tone } = solidOf(made);
  assert.deepEqual([Math.hypot(m[0], m[2]), m[5], Math.hypot(m[8], m[10])].map(value => Math.fround(value)), size.map(Math.fround));
  assert.ok(Math.abs(m[13] - (-1.2 + middle[1])) < 1e-6);
  assert.ok(tone.every(value => value > .85 && value < 1), tone.join());
  assert.equal(box.geometry.index.count, 30, '밑면은 없다');
  props.dispose();
});

test('확대나 물러남으로 시야가 달라지면 움직이지 않아도 다시 고른다', () => {
  const { props } = scene(), camera = new PerspectiveCamera(10, 2, .5, 3000);
  camera.position.set(-40, 0, 60); camera.updateMatrixWorld();
  props.update(camera, camera.position, true);
  assert.equal(props.counts().stair, 0);
  camera.fov = 60; camera.updateProjectionMatrix();
  props.update(camera, camera.position, true);
  assert.equal(props.counts().stair, 1);
  props.update(new OrthographicCamera(), null);
  assert.equal(props.group.visible, false);
  props.dispose();
});
