// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { watchSurface } from './route-surface.mjs';
import { routeMemory } from './route-memory.mjs';

function crossing() {
  const camera = new PerspectiveCamera(60, 1, .5, 900);
  camera.position.set(0, 30, 0);
  camera.lookAt(0, 0, -1);
  camera.updateMatrixWorld();
  const tile = () => ({ planned: true, group: { visible: true } });
  const tiles = new Map([['-12_-1', tile()], ['-13_-1', tile()]]);
  const uniforms = {
    farCells: { value: (1 << 12) | (1 << 11) }, farCellCorner: { value: { x: -1924, y: -2400 } },
    farCellSize: { value: 960 }, farAim: { value: { x: 0, y: 0 } },
    farInner: { value: 800 }, farOuter: { value: 1850 },
  };
  const far = { visible: true, parent: { visible: true, parent: {} } };
  const info = { render: { frame: 0 } }, renderer = { info, properties: { get: () => ({ uniforms }) } };
  const page = { lapTrail: {}, __battle: {
    camera, renderer, view: { tank: new Vector3() }, field: { tiles, stats: { driven: 99450 } },
    world: { frame: { at: x => x < -4 ? '-13_-1' : '-12_-1' }, scene: { getObjectByName: () => far } },
  } };
  watchSurface(page);
  const draw = now => { info.render.frame++; page.lapSurface(now); };
  return { camera, page, far, uniforms, tiles, draw, ...page.lapTrail.surface };
}

test('주행 중 옆 조각의 지면 표시와 전차 아래의 원경 가림을 구별한다', () => {
  const { page, tiles, uniforms, draw, under, near } = crossing();
  draw(20);
  assert.equal(near.missing, 0);
  uniforms.farCells.value = 1 << 12;
  draw(40);
  page.lapSurface(43);
  draw(57);
  assert.equal(under.missing, 0);
  assert.equal(near.checked, 3);
  assert.equal(near.missing, 2);
  assert.deepEqual(near.longest, { id: '-13_-1', since: 40, metres: 99450, frames: 2, ms: 17 });
  uniforms.farCells.value = 1 << 11;
  draw(74);
  assert.equal(under.missing, 1);
  uniforms.farCells.value |= 1 << 12;
  tiles.get('-12_-1').group.visible = false;
  draw(91);
  tiles.get('-12_-1').group.visible = true;
  draw(107);
  assert.equal(under.missing, 2);
  assert.equal(under.checked, 6);
  assert.equal(under.current, undefined);
  assert.equal(under.longest.id, '-12_-1');
});

test('측정하지 못한 가림 상태와 화면 밖을 향한 카메라는 미측정으로 남긴다', async () => {
  const { camera, page, far, uniforms, draw, under, near } = crossing();
  delete uniforms.farCells;
  draw(12);
  assert.equal(near.unknown, 1);
  assert.equal(under.unknown, 1);
  far.visible = false;
  camera.lookAt(0, 100, 0);
  camera.updateMatrixWorld();
  draw(28);
  assert.equal(near.unknown, 2);
  assert.equal(near.checked, 0);
  assert.equal(under.checked, 1);
  const samples = [];
  const monitor = routeMemory({ sample: async () => ({ pids: [] }) }, row => samples.push(row));
  monitor.position({ trail: page.lapTrail });
  await monitor.sample();
  assert.deepEqual(samples[0].game.surface, { under, near });
});
