// 정본: [60프레임](../../design/BATTLE-CANON.md#60프레임)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { farOnly, farPaint, farSky, gatherSky, nearOnly, readSky } from './world-real/far-light.js';
import { frameFloats, giveFrame, writeFrame } from './world-real/frame-values.js';

const chunks = { ...THREE.ShaderChunk };
const light = (k, [x, y, z], channel = 0) => [1, x, y, z, x * y, y * z, x * z, x * x, z * z].reduce((sum, term, i) => sum + term * k[i * 3 + channel], 0);
const sides = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [.6, .8, 0], [.48, -.6, .64], [-.36, .48, .8]];
/** 면이 받는 하늘빛을 곧이곧대로 더한 값. */
function gathered(sky, [x, y, z]) {
  const out = [0, 0, 0]; let sum = 0;
  for (let i = 0; i < 180; i++) for (let j = 0; j < 360; j++) {
    const tilt = (i + .5) / 180 * Math.PI - Math.PI / 2, turn = (j + .5) / 180 * Math.PI, u = Math.cos(tilt) * Math.cos(turn), v = Math.sin(tilt), w = Math.cos(tilt) * Math.sin(turn);
    const facing = u * x + v * y + w * z;
    if (facing > 0) { sky(u, v, w, out); sum += out[0] * facing * Math.cos(tilt) * (Math.PI / 180) ** 2; }
  }
  return sum;
}

test('하늘빛의 아홉 값은 면이 받는 하늘빛을 나타낸다', () => {
  const out = new Float32Array(27), plain = (x, y, z, c) => { c[0] = c[1] = c[2] = .5; };
  readSky(plain); gatherSky(out);
  for (const side of sides) assert.ok(Math.abs(light(out, side) - Math.PI / 2) < .01);
  // 위가 밝고 해 쪽이 더 밝은 하늘.
  const day = (x, y, z, c) => { c[0] = c[1] = c[2] = (y > 0 ? .4 + .4 * y : .15) + .5 * Math.max(0, .6 * x + .5 * y + .6245 * z) ** 19; };
  readSky(day); gatherSky(out);
  for (const side of sides) { const want = gathered(day, side); assert.ok(Math.abs(light(out, side) - want) < .05 * Math.PI, `${side}: ${light(out, side)} ≠ ${want}`); }
});

test('돌려 놓은 하늘은 three.js 가 하늘 그림을 돌리는 쪽과 같다', () => {
  const out = new Float32Array(27), turned = new Float32Array(27), angle = .7, back = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, angle, 0)).transpose();
  readSky((x, y, z, c) => { c[0] = c[1] = c[2] = .5 + .3 * x + .2 * y * z; });
  gatherSky(out); gatherSky(turned, angle);
  for (const side of sides) assert.ok(Math.abs(light(turned, side) - light(out, new THREE.Vector3(...side).applyMatrix4(back).toArray())) < .01);
});

test('데스크톱의 빛 셰이더는 그대로다', () => {
  for (const name of ['envmap_physical_pars_fragment', 'lights_fragment_begin', 'lights_fragment_end']) assert.doesNotMatch(chunks[name], /FAR_LIGHT|farShare/);
});

test('먼 길은 하늘 그림과 공용 값이 있는 재질에만 들고, 가까운 길의 괄호를 닫는다', () => {
  const open = text => text.split('{').length - text.split('}').length;
  const begin = nearOnly(chunks.lights_fragment_begin), end = farOnly(chunks.lights_fragment_end);
  assert.equal(open(begin) + open(end), open(chunks.lights_fragment_begin) + open(chunks.lights_fragment_end));
  assert.equal(open(begin), 1);
  assert.match(farSky(''), /defined\( FRAME_SHARED \) && defined\( USE_ENVMAP \)/);
  // 전투 유닛의 묶음 재질(merge.js)은 이 두 값을 물체마다의 값으로 바꾼다. 뒤쪽 조각에는 남지 않아야 한다.
  assert.match(farSky(''), /\* envMapIntensity/);
  assert.doesNotMatch(end, /receiveShadow|envMapIntensity/);
  assert.throws(() => nearOnly(''), /찾지 못했습니다/);
});

test('하늘빛과 두 거리와 켜진 등의 수를 공용 값의 끝에 적는다', () => {
  const out = new Float32Array(frameFloats), sky = { value: Float32Array.from({ length: 27 }, (_, i) => i) };
  giveFrame({ sky, farPaint });
  writeFrame(out, new THREE.Scene(), new THREE.PerspectiveCamera());
  const from = frameFloats - 36;
  assert.deepEqual([...out.slice(from, from + 8)], [0, 1, 2, farPaint.to ** 2, 3, 4, 5, farPaint.from ** 2]);
  assert.equal(out[19], 0);
});

test('금속은 먼 길에서도 해와 등의 반짝임과 하늘 그림을 남긴다', () => {
  const end = farOnly('');
  assert.equal(end.match(/if \( farMetal \) farGlint \+= lit \* BRDF_GGX/g).length, 2);
  assert.match(end, /material\.roughness > 0\.45 && ! farMetal \? /);
});

test('먼 길의 그림자도 그림자 지도의 가장자리에서 같은 폭으로 옅어진다', async () => {
  await import('./world-real/atmosphere.js');
  const [, width] = THREE.ShaderChunk.shadowmap_pars_fragment.match(/shadowIntensity \* smoothstep\(0\., (\.\d+), min\(shadowEdge\.x, shadowEdge\.y\)\)/);
  assert.equal(Number(farOnly('').match(/smoothstep\( 0\.0, (0\.\d+), min\( rim\.x, rim\.y \) \)/)[1]), Number(width));
});
