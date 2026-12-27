// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import assert from 'node:assert/strict';

// 같은 자리를 읽는 뷰나 그림자도 버퍼별로 한 번만 등록한다. Three가 실제 전달한 구간을 센다.
export function attachUploads() {
  const L = window.__still, { gl } = L, { scene } = window.__battle;
  const buffers = new WeakMap(), matrices = new Set(), walls = new Set(), visible = new Set();
  function mark(mesh) {
    if (!mesh?.instanceMatrix) return;
    // 처음 시야 밖에 있던 파편도 회전 중에는 보인다.
    matrices.add(mesh.instanceMatrix);
    if (mesh.visible && mesh.count) visible.add(mesh.instanceMatrix);
  }
  function wall(mesh) {
    if (!mesh?.geometry) return;
    const { index, attributes } = mesh.geometry;
    if (index?.array) walls.add(index.array.buffer);
    for (const a of Object.values(attributes)) if (a.array) walls.add(a.array.buffer);
  }
  for (const building of window.__fell) {
    const data = building.rubbleMesh?.userData;
    if (!data) continue;
    for (const cut of data.cuts) if (cut.isMesh) wall(cut);
    for (const slot of data.scraps) if (slot?.set) {
      mark(slot.set.mesh);
      for (const mesh of slot.set.lent || []) mark(mesh);
    }
  }
  wall(scene.getObjectByName('Ruin walls'));
  wall(scene.getObjectByName('Ruin wall shadows'));
  for (const buffer of walls) buffers.set(buffer, 2);
  for (const m of matrices) buffers.set(m.array.buffer, 1);
  if (!matrices.size || !walls.size) throw Error('파편 또는 남은 벽을 찾지 못함');
  let current;
  const track = L.track = {
    proof: 0, warm: true,
    begin(row, start) {
      row.at = start;
      row.bytes = row.writes = row.matrixBytes = row.wallBytes = row.matrixWrites = row.wallWrites = 0;
      current = row;
    },
    end() { current = undefined; },
  };
  function count(data, first = 0, size = 0) {
    if (!data || typeof data === 'number' || (!current && !track.warm)) return;
    const stride = data.BYTES_PER_ELEMENT || 1;
    const bytes = size ? size * stride : data.byteLength - first * stride;
    const type = buffers.get(data.buffer || data);
    if (type === 1 && track.warm) track.proof += bytes;
    if (!current || !bytes) return;
    current.bytes += bytes;
    current.writes++;
    if (type === 1) { current.matrixBytes += bytes; current.matrixWrites++; }
    if (type === 2) { current.wallBytes += bytes; current.wallWrites++; }
  }
  const data = gl.bufferData, sub = gl.bufferSubData;
  gl.bufferData = function (target, source, usage, first, size) {
    const result = data.apply(this, arguments);
    count(source, first, size);
    return result;
  };
  gl.bufferSubData = function (target, offset, source, first, size) {
    const result = sub.apply(this, arguments);
    count(source, first, size);
    return result;
  };
  // 준비 중 이미 그리는 행렬 한 개를 다시 전송한다. 행렬 자체의 값은 바꾸지 않는다.
  for (const m of visible) {
    m.addUpdateRange(0, 16);
    m.needsUpdate = true;
  }
  return { matrices: matrices.size, walls: walls.size };
}

export function checkDrive(result) {
  const { frames, duration } = result;
  assert.equal(duration, 15000);
  assert.ok(result.proof >= 64, '행렬을 보낸 기록이 없음');
  assert.ok(result.warm >= 60 && result.controls >= frames.length, '주행 입력 확인');
  assert.equal(result.fell, result.expected);
  assert.deepEqual(result.extra, []);
  assert.deepEqual(result.errors, []);
  assert.equal(result.enemies, 0);
  assert.equal(result.lost, false);
  const a = frames[0], b = frames.at(-1);
  assert.ok(a.ms === 0 && b.ms >= duration - 250 && b.ms < duration, '측정 시간 확인');
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) > 5, '전차가 움직이지 않음');
  let angle = 0;
  for (const [i, row] of frames.entries()) {
    const previous = frames[i - 1];
    assert.ok(!i || row.ms > previous.ms);
    for (const key of ['d', 't', 'w', 'gap', ...(result.timed ? ['gpu'] : [])]) assert.ok(Number.isFinite(row[key]) && row[key] > 0, key);
    for (const key of ['matrixBytes', 'wallBytes', 'bytes', 'matrixWrites', 'wallWrites', 'writes']) {
      assert.ok(Number.isSafeInteger(row[key]) && row[key] >= 0, key);
    }
    assert.ok(row.matrixBytes + row.wallBytes <= row.bytes && row.matrixWrites + row.wallWrites <= row.writes);
    assert.ok([row.x, row.z, row.yaw, row.eye].every(Number.isFinite));
    if (i) {
      const step = row.eye - previous.eye;
      angle += Math.atan2(Math.sin(step), Math.cos(step));
    }
  }
  assert.ok(Math.abs(angle - 2 * Math.PI) < .2, '카메라 실제 회전량 ' + angle);
  return { metres: Math.hypot(b.x - a.x, b.z - a.z), degrees: angle * 180 / Math.PI };
}

// 전차와 카메라 위치를 덮어쓰지 않는다. 전투가 쓰는 조작 입력과 카메라 목표 각도만 정한다.
export async function drive(expected) {
  const battle = window.__battle, { field, late, camera, tankRoot, game } = battle;
  const L = window.__still, duration = 15000, spin = 2 * Math.PI / duration;
  const helm = field.helm, due = performance.now() + 60000;
  const wait = async condition => {
    while (!condition()) {
      if (performance.now() > due) throw Error('주행 시간 초과, 기록 ' + L.rows?.length + '장, 행렬 ' + L.track.proof + '바이트');
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  };
  if ((!L.ext && !L.cpuOnly) || L.md) throw Error('GPU 질의 또는 일괄 그리기 오류 ' + L.md);
  const metered = when => { if (document.querySelector('#battle-meter')?.hidden !== false) throw Error('FPS 표시가 꺼져 있음: ' + when); };
  metered('재기 전');
  let controls = 0;
  L.disjoint = false;
  L.rows = [];
  try {
    await wait(() => L.rows.length >= 60);
    const resting = L.rows.length;
    L.track.warm = false;
    if (!L.track.proof) throw Error('준비 중 실제 파편 행렬을 확인하지 못함');
    const before = performance.now(), startAt = before + 1500;
    let first;
    field.helm = dt => {
      controls++;
      late.tgtYaw = spin * (performance.now() - startAt);
      return helm.call(field, dt, 1.75 / (late.steeringPolicy.maxFwd * field.tankSpeed()), 0, true);
    };
    L.pose = row => {
      if (row.at < startAt) return;
      first ??= row.at;
      row.ms = row.at - first;
      row.x = tankRoot.position.x;
      row.z = tankRoot.position.z;
      row.yaw = late.camYaw;
      const e = camera.matrixWorld.elements;
      row.eye = Math.atan2(e[8], e[10]);
      row.update = battle.cost.update;
      row.show = battle.cost.show;
    };
    delete battle.eye;
    battle.hold(false);
    await wait(() => L.rows.at(-1)?.ms >= duration);
    battle.hold(true);
    const all = L.rows;
    L.rows = undefined;
    await wait(() => !L.wait.length);
    if (L.disjoint) throw Error('GPU 질의 도중 시계가 바뀜');
    metered('재는 동안');
    const frames = all.filter(row => row.ms >= 0 && row.ms < duration);
    const wanted = new Set(window.__fell.slice(0, expected).map(b => b.key));
    const keys = Object.entries(field.ruinsLeft().tiles).flatMap(([tile, ids]) => ids.map(id => tile + '|' + id));
    return { frames, duration, controls, warm: resting, proof: L.track.proof, timed: !L.cpuOnly,
      fell: keys.length, extra: keys.filter(key => !wanted.has(key)), expected, errors: field.stats.errors,
      enemies: game.enemies.filter(e => e.alive).length, lost: L.gl.isContextLost() };
  } finally {
    battle.hold(true);
    field.helm = helm;
    L.pose = L.rows = undefined;
  }
}
