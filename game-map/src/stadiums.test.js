// 정본: [서울 랜드마크](../../design/TERRAIN-DATA-CANON.md#도시)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { checkIndex } from './mapped/tile-index.js';
import { partsMaterial } from './world-real/parts.js';
import { assembleSeoulBuildings, civicLandmarks, seoulPlans, standsIn } from './world-real/seoul-landmarks.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
const open = path => existsSync(new URL(path + '.gz', root)) ? gunzipSync(readFileSync(new URL(path + '.gz', root))) : readFileSync(new URL(path, root));
const readTile = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, JSON.parse(open(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`))])));
/** 이름: [조각, 최고 높이의 아래와 위, 기록을 대신하는 건물 수, 가까운 모형의 삼각형 상한]. */
const wanted = { 서울월드컵경기장: ['-21_-2', 49, 50.2, 2, 16000], '목동종합운동장 주경기장': ['-22_3', 30, 41, 3, 9000], 목동야구장: ['-22_3', 30, 41, 4, 9000], 효창운동장: ['-15_1', 30, 41, 1, 9000], 잠실야구장: ['-5_5', 30, 41, 1, 12000] };

test('서울의 경기장 다섯 곳은 낮은 판 대신 관중석이 있는 모형으로 선다', () => {
  for (const [name, [id, low, high, records, most]] of Object.entries(wanted)) {
    const data = readTile(id), ground = groundSampler(data.elevation), plans = seoulPlans(data, ground), plan = plans.find(item => item.name === name);
    assert.ok(plan, name);
    const replaced = standsIn(plans, data.structures.buildings), group = new THREE.Group();
    assert.equal(plan.shells.length, records, name);
    assert.ok(plan.shells.every(shell => replaced.includes(shell.id)), name);
    assert.deepEqual(plan.stands, plan.shells.map(shell => shell.id), name);
    assembleSeoulBuildings(group, civicLandmarks([plan]), data.manifest, ground, partsMaterial('stadium', undefined, [0, -1000, 0]));
    const triangles = [];
    for (const mesh of group.children) {
      const geometry = mesh.userData.make();
      geometry.computeBoundingBox();
      assert.ok([...geometry.attributes.position.array, ...geometry.attributes.normal.array].every(Number.isFinite), name);
      const { min, max } = geometry.boundingBox;
      assert.ok(max.y > low && max.y < high, `${name} ${max.y}`);
      triangles.push(geometry.index.count / 3);
      // 가운데 경기장은 비어 있고 관중석이 그 둘레를 두른다.
      const mid = new THREE.Raycaster(new THREE.Vector3(0, 90, 0), new THREE.Vector3(0, -1, 0)).intersectObject(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
      assert.equal(mid.length, 0, name);
      assert.ok(max.x - min.x > 100 && max.z - min.z > 100, name);
    }
    assert.ok(triangles[0] < most && triangles[1] < triangles[0] * .6, `${name} ${triangles}`);
  }
});
