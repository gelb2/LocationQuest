import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { BoxGeometry, BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial } from 'three';
import { cameraOcclusion } from './world-real/occlusion.js';
import { GeometryBatch } from './world-real/geometry.js';
import { battleWork } from './battle/work.js';
import { bindPiece, clipEach, cutCounts, cutSource, eachPiece, eachReady, giveBack, mountPieces, piece, soup, spare, stockPieces } from './battle/cut.js';
import { cutJob, warmJob } from './battle/cut-job.js';

function triangle(count = 3) {
  const position = new Float32Array(count * 3);
  position[3] = position[7] = 1;
  return { count, position, normal: new Float32Array(count * 3).fill(1), uv: new Float32Array(count * 2) };
}

test('절단 조각은 이전 건물의 가림 번호를 새 번호로 덮고 일반 지도의 번호는 건드리지 않는다', () => {
  const material = new MeshBasicMaterial(), cover = cameraOcclusion(material), tile = {};
  const original = new Mesh(new BoxGeometry(), material);
  const ids = new BufferAttribute(new Uint16Array(original.geometry.attributes.position.count).fill(37), 1);
  original.geometry.setAttribute('coverOwner', ids);
  cover.add(original, true, tile, 'old');
  assert.ok(ids.array.every(x => x === 37));
  stockPieces();
  const mesh = piece(triangle(), material), owners = mesh.geometry.attributes.coverOwner, { start } = mesh.geometry.drawRange;
  cover.add(mesh, true, tile, 'first');
  const first = owners.array[start];
  assert.ok(first > 0);
  giveBack(mesh);
  const again = piece(triangle(), material);
  assert.ok(again === mesh);
  cover.add(again, true, tile, 'second');
  assert.equal(again.geometry.attributes.coverOwner, owners);
  assert.notEqual(owners.array[start], first);
  assert.ok(owners.array.subarray(start, start + 3).every(x => x === tile.coverOwners.get('second')));
  giveBack(again);
  cover.release(tile);
  cover.dispose();
});

test('건물과 교량의 절단 조각은 재사용 중에도 층의 위치와 가시성을 따르고 장면 등록 수가 일정하다', () => {
  stockPieces();
  const root = new Group(), tier = new Group(), material = new MeshBasicMaterial();
  let close;
  mountPieces(root, { defer: cleanup => { close = cleanup; } }, material);
  const initial = root.children.length;
  const data = triangle(3603);
  const mesh = piece(data, material, [1, 2, 3]);
  bindPiece(mesh, tier);
  tier.position.set(5, 3, 7);
  root.updateMatrixWorld();
  assert.deepEqual(mesh.matrixWorld.elements.slice(12, 15), [5, 3, 7]);
  assert.equal(mesh.parent.visible, true);
  tier.visible = false;
  root.updateMatrixWorld();
  assert.equal(mesh.parent.visible, false);
  assert.deepEqual(mesh.geometry.boundingBox.min.toArray(), [-1, -2, -3]);
  assert.equal(mesh.geometry.drawRange.count, 3603);
  const { normal } = mesh.geometry.attributes;
  assert.equal(normal.array[mesh.geometry.drawRange.start * normal.itemSize + 1], 127);
  giveBack(tier);
  assert.equal(tier.userData.cuts.length, 0);
  const custom = triangle();
  custom.finish = new Float32Array([.1, .2, .3, .4, .5, .6, .7, .8, .9]);
  const special = piece(custom, material), { finish } = special.geometry.attributes;
  assert.equal(finish.isFloat16BufferAttribute, true);
  assert.equal(finish.itemSize, 4);
  for (let i = 0; i < 3; i++) {
    const base = (special.geometry.drawRange.start + i) * 4;
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(T.DataUtils.fromHalfFloat(finish.array[base + c]) - custom.finish[i * 3 + c]) <= 1e-3);
    assert.equal(T.DataUtils.fromHalfFloat(finish.array[base + 3]), 1);
  }
  giveBack(special);
  const count = cutCounts().filter(bin => bin.kind === 'plain').reduce((sum, bin) => sum + bin.size, 0);
  const old = new Group(), next = new Group();
  const first = piece(triangle(), material);
  bindPiece(first, old);
  for (let i = 1; i <= count; i++) bindPiece(piece(triangle(), material), next);
  assert.equal(old.userData.cuts.length, 0);
  assert.equal(first, next.userData.cuts.at(-1));
  giveBack(old);
  assert.equal(first.parent.visible, true);
  assert.equal(root.children.length, initial);
  assert.equal(cutCounts().reduce((n, bin) => n + bin.overflow, 0), 1);
  giveBack(next);
  assert.equal(spare().length, initial);
  close();
  assert.equal(root.children.length, 0);
});

test('파괴 계산이 읽는 정점·법선·벽면·색상은 기본 장면을 만든 뒤 읽은 값과 같다', async () => {
  const { addBatch, GeometryBatch, PaintedBatch } = await import('./world-real/geometry.js');
  const { cutCollector, soup } = await import('./battle/cut.js');
  const material = new MeshBasicMaterial(), group = new Group(), cut = cutCollector();
  assert.equal(addBatch(cut, new GeometryBatch(), material), undefined);
  for (const batch of [new GeometryBatch(), new GeometryBatch({ textured: false }), new PaintedBatch()]) {
    (batch.in ? batch.in(0x788199) : batch).triangle([1, 2, 3], [7, 1, -4], [-1, 3.4, 6]);
    const original = addBatch(group, batch, material, { cast: true });
    const source = addBatch(cut, batch, material, { cast: true });
    assert.equal(source.geometry, undefined);
    assert.equal(source.castShadow, original.castShadow);
    assert.deepEqual(soup(source, [11.5, -2, 9]), soup(original, [11.5, -2, 9]));
  }
  assert.equal(group.children.length, 3);
  assert.equal(cut.children.length, 3);
});

test('장면에 고정한 균열은 원래 층을 따라가며 고갈 후 이전 건물에 되돌아가지 않는다', async () => {
  const { wallCracks } = await import('./battle/wall-damage.js');
  const mark = new Mesh(new BoxGeometry(), new MeshBasicMaterial()), root = new Group();
  const house = key => ({ key, tiers: [{ grp: new Group() }] });
  const first = house('a'), second = house('b'), drawn = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 1), cracks = wallCracks([mark], drawn);
  let close;
  cracks.mount(root, { defer: cleanup => { close = cleanup; } });
  first.tiers[0].grp.position.set(3, 4, 5);
  cracks.take(first, 0).position.set(1, 1, 1);
  root.updateMatrixWorld(true);
  assert.deepEqual(mark.matrixWorld.elements.slice(12, 15), [4, 5, 6]);
  cracks.leave(first);
  assert.equal(mark.visible, false);
  cracks.take(second, 0).position.set(0, 0, 0);
  cracks.open(first);
  root.updateMatrixWorld(true);
  assert.equal(drawn.parent, root);
  assert.equal(cracks.counts().overflow, 1);
  assert.deepEqual(mark.matrixWorld.elements.slice(12, 15), [0, 0, 0]);
  close();
  assert.equal(root.children.length, 0);
});

test('고가 두 조각을 다시 쓰며 표시 한도와 관계없이 원래 지지면과 중심을 지킨다', async () => {
  const { wireStrips } = await import('./battle/strips.js');
  const root = new Group(), material = new MeshBasicMaterial();
  const strips = wireStrips({ mats: { deck: material, bridge: material, darkMetal: material, laneYellow: material, laneWhite: material } });
  let close;
  stockPieces();
  mountPieces(root, { defer: cleanup => { close = cleanup; } }, material);
  const rows = [0, 16, 32].map(z => ({ l: [-5, z], r: [5, z], y: 7, left: 0, right: 0 }));
  const b = { low: 0, high: 32, deckY: 7, bridge: { strip: { id: 'deck', kind: 'viaduct', from: 0 }, rows, marks: [0, 16, 32] } };
  strips.halve(b);
  const [first, second] = b.halves, center = first.center.slice(), ring = structuredClone(first.ring);
  assert.deepEqual(first.grp.position.toArray(), [0, 7, 8]);
  assert.deepEqual(second.grp.position.toArray(), [0, 7, 24]);
  assert.ok(first.grp.userData.cuts.length > 0);
  root.updateMatrixWorld();
  const before = first.grp.userData.cuts[0].matrixWorld.elements.slice(12, 15);
  assert.deepEqual(before, [0, 7, 8]);
  const others = Array.from({ length: strips.counts().size - 1 }, () => ({}));
  for (const owner of others) strips.take(owner);
  assert.equal(first.grp, null);
  assert.deepEqual(first.center, center);
  assert.deepEqual(first.ring, ring);
  strips.discard(first);
  assert.equal(strips.counts().active, strips.counts().size);
  strips.discard(second);
  strips.discard(others);
  assert.equal(strips.counts().active, 0);
  assert.ok(cutCounts().every(bin => bin.active === 0));
  close();
});

test('떼어 둔 건물은 화면과 표적에서 빠지고 원래 층·가림·충돌 윤곽을 회복한다', async () => {
  const { clearModel, restoreModel } = await import('./battle/models.js');
  const { Raycaster, Vector3 } = await import('three');
  const group = new Group(), model = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  model.userData.house = 1;
  model.layers.enable(6);
  const other = model.clone(), hidden = model.clone();
  hidden.visible = false;
  other.userData.house = 2;
  group.add(other, model, hidden);
  const b = { tile: { group, offset: [0, 0] }, item: { id: 1 }, ring: [[1, 2], [2, 3]] };
  const ray = new Raycaster(new Vector3(0, 0, 2), new Vector3(0, 0, -1));
  ray.layers.enableAll();
  const before = ray.intersectObject(model).length, mask = model.layers.mask;
  assert.ok(before);
  clearModel(b, () => 0);
  clearModel(b, () => 0);
  assert.equal(b.stood.length, 2);
  assert.equal(model.visible, false);
  assert.equal(other.visible, true);
  assert.equal(ray.intersectObject(model).length, 0);
  assert.deepEqual(group.children, [other, model, hidden]);
  restoreModel(b);
  assert.equal(model.layers.mask, mask);
  assert.equal(model.visible, true);
  assert.equal(hidden.visible, false);
  assert.equal(ray.intersectObject(model).length, before);
  assert.deepEqual(b.ring, [[1, 2], [2, 3]]);
});

test('강 위 도로교 절단은 투명 접지 그림자를 건너뛰고 원래 난간·연석·상판과 같은 정점을 쓴다', async () => {
  const { assembleBridges } = await import('./world-real/bridges.js');
  const { cutCollector, soup } = await import('./battle/cut.js');
  const deck = { id: 'river', source: 'bridges', widthM: 10, deckY: 7, crossesWater: true, holes: [],
    ring: [[0, 0], [10, 0], [10, 35], [0, 35], [0, 0]] };
  const group = new Group(), cut = cutCollector(), material = new MeshBasicMaterial();
  const mats = { deck: material, bridge: material, span: material, footway: material, darkMetal: material };
  const original = Math.random;
  let calls = 0;
  Math.random = () => { calls++; return .28; };
  try {
    assembleBridges(group, [deck], [], mats);
    const expected = calls;
    calls = 0;
    assembleBridges(cut, [deck], [], mats);
    assert.equal(calls, expected);
  } finally { Math.random = original; }
  const sources = group.children.filter(mesh => !mesh.material.transparent);
  assert.ok(group.children.some(mesh => mesh.material.transparent));
  assert.ok(sources.some(mesh => mesh.isInstancedMesh));
  assert.equal(cut.children.length, sources.length);
  for (const [i, mesh] of sources.entries()) {
    assert.equal(cut.children[i].isObject3D, undefined);
    assert.deepEqual(soup(cut.children[i], [5, 0, -11]), soup(mesh, [5, 0, -11]));
  }
});

test('같은 골조에 가림 번호와 기울기 벡터를 다시 빌려도 먼저 맞은 건물의 상태가 보존된다', async () => {
  const { reserveCover } = await import('./world-real/occlusion.js');
  const { borrowLean, returnLean, setLean, upright, wallDamage } = await import('./battle/wall-damage.js');
  const { Vector3 } = await import('three');
  const box = reserveCover(new BoxGeometry()), material = new MeshBasicMaterial(), cover = cameraOcclusion(material);
  const core = new Mesh(box, material), owners = box.attributes.coverOwner, tile = {};
  cover.add(core, true, tile, 'old');
  cover.add(core, true, tile, 'new');
  assert.equal(box.attributes.coverOwner, owners);
  assert.ok(owners.array.every(value => value === tile.coverOwners.get('new')));
  assert.equal(owners.updateRanges[0].count, box.attributes.position.count);
  const walls = wallDamage(), work = new Vector3();
  const first = { key: 'a', state: 'intact', maxHp: 20, hp: 5, leanAxis: upright };
  const other = { key: 'b', leanAxis: upright };
  setLean(first, 3, 0, 4);
  assert.deepEqual(upright.toArray(), [1, 0, 0]);
  borrowLean(first, work);
  assert.equal(first.leanAxis, work);
  returnLean(first);
  walls.leave(first);
  borrowLean(other, work);
  assert.deepEqual(other.leanAxis.toArray(), [1, 0, 0]);
  setLean(other, 0, 0, -1);
  returnLean(other);
  const restored = { key: 'a', leanAxis: upright };
  assert.ok(walls.open(restored));
  borrowLean(restored, work);
  assert.deepEqual(restored.leanAxis.toArray(), [3 * .2, 0, 4 * .2]);
  cover.release(tile);
  cover.dispose();
});

test('제작기 벽을 자른 조각은 마감 번호와 색의 성분 수를 원래 벽에서 이어받는다', () => {
  stockPieces();
  const geometry = new T.BufferGeometry(), set = (name, size, value) => geometry.setAttribute(name, new T.Float32BufferAttribute(Array.from({ length: 3 * size }, (_, i) => value(i)), size));
  set('position', 3, i => [0, 0, 0, 4, 0, 0, 0, 4, 0][i]); set('normal', 3, i => i % 3 === 2 ? 1 : 0); set('uv', 2, () => 0); set('color', 3, () => .5); set('slot', 4, i => [7, .25, .5, 3][i % 4]);
  const material = new T.MeshStandardMaterial(), work = battleWork(), mark = work.mark(), made = [];
  clipEach(soup({ geometry, material }, undefined, undefined, work), [[1, 0, 0, 1]], work, part => eachPiece(part, material, [0, 0, 0], mesh => made.push(mesh)));
  work.rewind(mark);
  assert.equal(made.length, 1);
  const { attributes, drawRange } = made[0].geometry;
  assert.equal(attributes.color.itemSize, 4);
  assert.equal(attributes.color.normalized, true);
  assert.equal(attributes.slot.isFloat16BufferAttribute, true);
  for (let i = 0; i < drawRange.count; i++) {
    const at = drawRange.start + i;
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(attributes.color.getComponent(at, c) - .5) < .01);
    assert.equal(attributes.color.getComponent(at, 3), 1);
    assert.deepEqual([attributes.slot.getX(at), attributes.slot.getY(at), attributes.slot.getZ(at), attributes.slot.getW(at)], [7, .25, .5, 3]);
  }
});

test('제작기 외벽(Parts wall)과 4성분 finish·warmJob 은 M2 패킹 규약(slot·sqrt(color/7)·lift)을 지킨다', () => {
  stockPieces();
  const material = new T.MeshStandardMaterial();
  material.userData.library = {};
  const set3 = (g, name, size, fn) => g.setAttribute(name, new T.Float32BufferAttribute(Array.from({ length: 3 * size }, (_, i) => fn(i)), size));
  const raw = new T.BufferGeometry();
  set3(raw, 'position', 3, i => [0, 3.3, 0, 4, 3.3, 0, 0, 7.3, 0][i]);
  set3(raw, 'normal', 3, i => i % 3 === 2 ? 1 : 0);
  set3(raw, 'uv', 2, () => 0);
  set3(raw, 'color', 3, i => [6.5, 2.0, 0.5][i % 3]);
  set3(raw, 'slot', 4, i => [7, .25, .5, 3][i % 4]);
  const work = battleWork(), mark = work.mark(), made = [];
  clipEach(soup({ geometry: raw, material }, undefined, undefined, work), [[1, 0, 0, 1]], work, part => eachPiece(part, material, [0, 3.3, 0], mesh => made.push(mesh)));
  work.rewind(mark);
  assert.equal(made.length, 1);
  const { attributes, drawRange } = made[0].geometry;
  assert.equal(attributes.color.isFloat16BufferAttribute, true);
  assert.equal(attributes.color.normalized, false);
  const decode = v => { const f = T.DataUtils.fromHalfFloat(v); return f * f * 7; };
  for (let i = 0; i < drawRange.count; i++) {
    const at = drawRange.start + i;
    assert.ok(Math.abs(decode(attributes.color.array[at * 4]) - 6.5) < .03);
    assert.ok(Math.abs(decode(attributes.color.array[at * 4 + 1]) - 2.0) < .02);
    assert.ok(Math.abs(decode(attributes.color.array[at * 4 + 2]) - 0.5) < .01);
    assert.equal(Math.round(T.DataUtils.fromHalfFloat(attributes.slot.array[at * 4]) * 255), 7);
    assert.ok(Math.abs(T.DataUtils.fromHalfFloat(attributes.slot.array[at * 4 + 3]) * 25 - 3) < .05);
    assert.ok(Math.abs(T.DataUtils.fromHalfFloat(attributes.lift.array[at]) - -3.3) < .01);
  }
  const warm = warmJob(), warmSlot = warm.parts[1].attributes.find(a => a.name === 'slot');
  assert.ok(warmSlot.array instanceof Uint8Array);
  assert.equal(warmSlot.normalized, true);
  assert.equal(warmSlot.array[0], 0);
  const enc = v => Math.round(Math.sqrt(Math.min(1, Math.max(0, v / 7))) * 255);
  const job = cutJob({
    h: 10, floor: 3.3, tall: false, push: [1, 0],
    parts: [{
      first: 0, count: 3, index: new Uint32Array([0, 1, 2]), shift: [0, 0, 0], paint: 4,
      attributes: [
        { name: 'position', array: new Float32Array([0, 0, 0, 4, 0, 0, 0, 6.6, 0]), size: 3 },
        { name: 'normal', array: new Int8Array(12).fill(127), size: 4, normalized: true },
        { name: 'uv', array: new Float32Array(6), size: 2 },
        { name: 'color', array: new Uint8Array([enc(6.5), enc(2.0), enc(0.5), 255, enc(6.5), enc(2.0), enc(0.5), 255, enc(6.5), enc(2.0), enc(0.5), 255]), size: 4, normalized: true, colorGamma: 7 },
        { name: 'slot', array: new Uint8Array([7, 64, 128, 31, 7, 64, 128, 31, 7, 64, 128, 31]), size: 4, normalized: true, slotScale: [255, 1, 1, 25] },
      ],
    }],
  });
  const bytes = new Uint8Array(job.buffer), topRow = job.rows.find(r => r.tier >= 2);
  assert.ok(topRow && topRow.at.lift !== undefined);
  const ready = [];
  eachReady(bytes, topRow, material, mesh => ready.push(mesh));
  assert.equal(ready.length, 1);
  const rAt = ready[0].geometry.drawRange.start, rAttrs = ready[0].geometry.attributes;
  assert.ok(Math.abs(decode(rAttrs.color.array[rAt * 4]) - 6.5) < .1);
  assert.equal(Math.round(T.DataUtils.fromHalfFloat(rAttrs.slot.array[rAt * 4]) * 255), 7);
  assert.ok(Math.abs(T.DataUtils.fromHalfFloat(rAttrs.lift.array[rAt]) - -3.3) < .01);
  const fin = new T.BufferGeometry();
  set3(fin, 'position', 3, i => [0, 0, 0, 1, 0, 0, 0, 1, 0][i]);
  set3(fin, 'normal', 3, i => i % 3 === 2 ? 1 : 0);
  set3(fin, 'uv', 2, () => 0);
  set3(fin, 'finish', 4, i => [1, 2, 3, 9][i % 4]);
  const fMark = work.mark(), fSoup = soup({ geometry: fin, material: new T.MeshStandardMaterial() }, undefined, undefined, work);
  assert.equal(fSoup.finish[fSoup.first * 3], 1);
  assert.equal(fSoup.finish[fSoup.first * 3 + 2], 3);
  work.rewind(fMark);
});

test('GeometryBatch의 반정밀도 rimValues는 batchSoup(work / !work)에서 실수 rim으로 풀린다', () => {
  stockPieces();
  const batch = new GeometryBatch(), material = new T.MeshStandardMaterial();
  batch.walls({ ring: [[0, 0], [4, 0]], holes: [] }, 0, 3.3, { base: 0, height: 3.3, tone: .5 });
  const source = cutSource(batch, material);
  const plain = soup(source);
  assert.ok(plain.rim instanceof Float32Array);
  const work = battleWork(), mark = work.mark(), pooled = soup(source, undefined, undefined, work);
  assert.ok(Math.abs(plain.rim[0] - 4) < .01);
  assert.ok(Math.abs(plain.rim[1] - 3.3) < .02);
  assert.ok(Math.abs(plain.rim[2] - .5) < .01);
  const base = pooled.first * 3;
  assert.deepEqual(Array.from(pooled.rim.subarray(base, base + 18)), Array.from(plain.rim));
  const mesh = piece(plain, material);
  const rAt = mesh.geometry.drawRange.start, rimAttr = mesh.geometry.attributes.rim;
  assert.ok(Math.abs(rimAttr.getX(rAt) - 4) < .01);
  assert.ok(Math.abs(rimAttr.getY(rAt) - 3.3) < .02);
  assert.ok(Math.abs(rimAttr.getZ(rAt) - .5) < .01);
  giveBack(mesh);
  work.rewind(mark);
});
