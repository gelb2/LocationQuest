// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 탐색에서 켠 것이 전투와 첫 화면의 비행에 남지 않는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { makeBeacon } from './world-real/beacon.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const map = read('./world-real/map.js');
/** 지도 코드의 한 식을 그대로 셈한다. */
const says = (pattern, names) => (...values) => new Function(...names, `return ${map.match(pattern)[1]};`)(...values);

test('고른 장소의 고리와 빛기둥은 탐색에서만 보인다', () => {
  const scene = new THREE.Scene(), beacon = makeBeacon(scene, () => 0), hides = says(/beacon\.draw\((.+)\);\n\s*beacon\.tick/, ['battle', 'near', 'still']);
  try {
    beacon.show([10, 20]);
    beacon.draw(hides(undefined, false, false));
    assert.equal(scene.children[0].visible, true, '탐색');
    beacon.draw(hides(undefined, true, false));
    assert.equal(scene.children[0].visible, false, '가까이 본 장소');
    beacon.draw(hides({}, false, false));
    assert.equal(scene.children[0].visible, false, '전투');
  } finally { beacon.dispose(); }
});
