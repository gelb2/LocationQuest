// 정본: tools/factory/README.md
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { BufferAttribute, BufferGeometry } from 'three';
import { openModels, packModels, readsBack, signOf } from './world-real/factory/baked.js';
import { partsModel } from './world-real/factory/index.js';
import { smallParts } from './world-real/small-attributes.js';

const ring = [[0, 0], [24, 0], [24, 15], [0, 15], [0, 0]], context = { outlines: [ring], holes: [], year: 1998, use: '교육연구시설', heightM: 16, floors: 4 };
const json = { v: 1, name: '시험', ops: [{ op: 'module', id: 'landmark', at: [0, 0, 0], turn: 0, args: { type: 'school', name: '시험학교', facing: 180, seed: 7 } }] };

test('미리 세운 명소 모형은 브라우저가 세워 GPU에 올리는 모형과 바이트까지 같다', () => {
  const made = partsModel(json, context), sign = signOf('0123456789ab', context), find = openModels(packModels([{ key: 'a:0', sign, made }])), read = find('a:0', sign)();
  // 지도는 부품의 방향과 색을 4바이트로 바꿔 올린다. 묶음은 그 값을 담고, 넘겨받은 모형은 그대로 둔다.
  assert.ok(made.parts.attributes.normal.array instanceof Float32Array);
  smallParts(made.parts);
  assert.equal(read.triangles, made.triangles);
  assert.deepEqual(read.trees, made.trees);
  for (const part of ['parts', 'wall']) {
    if (!made[part]) { assert.equal(read[part], undefined); continue; }
    assert.deepEqual(read[part].index.array, made[part].index.array);
    assert.deepEqual(Object.keys(read[part].attributes), Object.keys(made[part].attributes));
    for (const [name, { array, itemSize, normalized }] of Object.entries(made[part].attributes)) {
      const { array: found, itemSize: width, normalized: scaled } = read[part].attributes[name];
      assert.deepEqual([width, scaled, found.constructor], [itemSize, normalized, array.constructor], name);
      assert.ok(Buffer.from(found.buffer, found.byteOffset, found.byteLength).equals(Buffer.from(array.buffer, array.byteOffset, array.byteLength)), name);
    }
  }
});

test('같은 값이 6만 개를 넘거나 음의 영과 수가 아닌 값이 있어도 그대로 돌려준다', () => {
  const many = new Float32Array(3 * 70_001);
  for (let i = 0; i < many.length; i++) many[i] = i % 7 ? Math.sin(i) * 900 : -0;
  many[5] = NaN; many[many.length - 1] = Infinity;
  const wall = new BufferGeometry().setAttribute('position', new BufferAttribute(many, 3)).setIndex(new BufferAttribute(Uint32Array.of(0, 70_000, 1), 1));
  const read = openModels(packModels([{ key: 'a:0', sign: 'A', made: { wall, triangles: 1, trees: [] } }]))('a:0', 'A')().wall;
  assert.ok(Buffer.from(read.attributes.position.array.slice().buffer).equals(Buffer.from(many.buffer)));
  assert.deepEqual([...read.index.array], [0, 70_000, 1]);
  // 굽는 도구는 저장하기 전에 값 하나까지 대조한다.
  const row = { key: 'a:0', sign: 'A', made: { wall, triangles: 1, trees: [] } }, bytes = packModels([row]);
  assert.ok(readsBack(bytes, [row]));
  many[9] += 1;
  assert.ok(!readsBack(bytes, [row]));
});

test('건물 값이 다르면 미리 세운 모형을 쓰지 않는다', () => {
  const find = openModels(packModels([{ key: 'a:0', sign: signOf('0123456789ab', context), made: partsModel(json, context) }]));
  assert.equal(find('a:0', signOf('0123456789ab', { ...context, heightM: 17 })), undefined);
  assert.equal(find('b:0', signOf('0123456789ab', context)), undefined);
});

test('서울의 모든 조각에 건물 설정이 있고, 지도에 있는 조각은 구역 하나에만 든다', () => {
  const root = new URL('../public/cities/seoul/', import.meta.url), json = name => JSON.parse(readFileSync(new URL(name, root)));
  const index = json('tiles/index.json'), current = json('buildings/current.json'), zones = Object.values(JSON.parse(readFileSync(new URL('../geodata/cities/seoul/zone-tiles.json', import.meta.url)))).flat();
  assert.equal(new Set(zones).size, zones.length);
  assert.deepEqual(Object.keys(index.tiles).filter(id => !zones.includes(id)), []);
  // 건물이 없는 산 조각의 층은 작아서 압축하지 않은 파일이다.
  const layer = name => { const packed = new URL(name + '.gz', root); return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(new URL(name, root))); };
  for (const id of Object.keys(index.tiles)) {
    const file = new URL(`buildings/tiles/${id}-${current.tiles[id]}.json.gz`, root);
    assert.ok(existsSync(file), id);
    const settings = JSON.parse(gunzipSync(readFileSync(file))).buildings, buildings = layer(`tiles/${id}/structures-${index.tiles[id].layers.structures[0].slice(0, 12)}.json`).data.buildings;
    assert.deepEqual(buildings.filter(item => !settings[item.sourceId]).map(item => item.sourceId), [], id);
  }
});
