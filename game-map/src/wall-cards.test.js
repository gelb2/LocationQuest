// 정본: [벽과 지붕의 세 단계](../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { ShaderLib } from 'three';
import { facadeGrid } from './mapped/facade-grid.js';
import windows from './world-real/factory/windows.json' with { type: 'json' };
import { openingOf } from './world-real/factory/window-geometry.js';
import { cardBytes, cardSize, finishShade, shadeScale, wallCards } from './world-real/wall-cards.js';
import { farParts, farPlain, farRoof, farSkin, farTile } from './world-real/wall-far.js';
import { glassMaterial } from './world-real/factory/material-library.js';

const at = new URL('../public/assets/facades/', import.meta.url), { finishes } = JSON.parse(await readFile(new URL('finishes.json', at)));

test('창 그림은 벽, 창틀, 유리가 칸을 덮는 몫이고 셋을 더하면 한 칸이다', () => {
  const bytes = cardBytes(), page = cardSize ** 2 * 4;
  assert.equal(bytes.length, page * windows.length);
  windows.forEach((kind, layer) => {
    let glass = 0, whole = 0, least = Infinity;
    for (let i = layer * page; i < (layer + 1) * page; i += 4) {
      glass += bytes[i + 3]; whole += bytes[i + 1] + bytes[i + 3];
      least = Math.min(least, bytes[i] * shadeScale + bytes[i + 1] + bytes[i + 3]);
      assert.ok(bytes[i + 2] <= bytes[i + 3], '살은 유리 안에만 있다');
    }
    const cells = facadeGrid.columns * facadeGrid.rows / facadeGrid.size ** 2, opening = kind.rect && openingOf(kind), share = ([w, h]) => w * h * cells * 255;
    assert.ok(Math.abs(glass / cardSize ** 2 - (opening ? share(opening.span) : 0)) < 1, `${kind.id} 유리`);
    assert.ok(Math.abs(whole / cardSize ** 2 - (kind.rect ? share([kind.rect.width, kind.rect.height]) : 0)) < 1.5, `${kind.id} 창 전체`);
    // 가장 어두운 자리는 창 아래 띠의 그늘(24%)이다.
    assert.ok(least > 255 * .75 - 3, `${kind.id} ${least}`);
  });
});

test('창 그림은 압축하지 않고, 올린 뒤에는 받은 바이트를 놓는다', () => {
  const texture = wallCards();
  assert.equal(texture.userData.exact, true);
  assert.ok(texture.generateMipmaps);
  const { width, height, depth } = texture.image;
  assert.ok(width * height * depth * 4 * 4 / 3 < 5.3e6, '밉맵까지 5.2MB');
  texture.dispose();
});

test('마감의 그늘과 금속의 몫은 마감 그림의 평균이다', async () => {
  assert.deepEqual(Object.keys(finishShade), finishes.map(({ id }) => id));
  for (const { id, extra } of finishes) {
    const pixels = await sharp(new URL(extra.file, at).pathname).resize(128, 128).ensureAlpha().raw().toBuffer(), mean = [0, 0];
    for (let i = 0; i < pixels.length; i += 4) { mean[0] += pixels[i] / 255; mean[1] += pixels[i + 1] / 255; }
    mean.forEach((sum, i) => assert.ok(Math.abs(sum / (pixels.length / 4) - finishShade[id][i]) < .004, `${id} ${sum / (pixels.length / 4)}`));
  }
});

const library = { ids: finishes.map(({ id }) => id), mean: [], colorArray: {} }, unread = {};
const written = (paint, stage) => { const { vertexShader, fragmentShader } = ShaderLib.standard, shader = { uniforms: {}, vertexShader, fragmentShader, envMapMaxLod: 6 }; paint(shader, stage); return shader; };
const reads = ({ fragmentShader }) => fragmentShader.match(/texture(2D)?\((?!shadow)/g)?.length ?? 0;

test('임포스터는 그림을 많아야 한 장 읽고, 버리는 명령과 법선 그림이 없다', () => {
  for (const [name, paint, lod, picture] of [['설정 벽', farSkin({}, library), 2, 1], ['벽 12종', farPlain(unread), 2, 1], ['평지붕', farRoof(unread), 2, 1], ['전용 모형', farParts(unread, { value: 0 }, 0), 1, 0]]) {
    for (const [stage, most] of [[1, lod], [2, picture]]) {
      const shader = written(paint, stage), { vertexShader, fragmentShader } = shader;
      assert.equal(reads(shader), most, `${name} ${stage}`);
      assert.doesNotMatch(fragmentShader, /discard|undefined|NaN|\[object|normalMap2D|roughnessMap,/, name);
      assert.doesNotMatch(vertexShader, /undefined|NaN|\[object/, name);
      assert.match(vertexShader, /vSky\.rgb = textureLod\(envMap, around, 6\.0\)/, `${name}: 하늘빛은 꼭짓점에서 읽는다`);
      // 나중에 붙는 처리(가리는 건물, 그리는 끝, 눈, 안개)가 글을 넣는 자리.
      for (const seat of ['alphatest_fragment', 'normal_fragment_maps', 'opaque_fragment', 'fog_fragment', 'lights_fragment_begin']) assert.ok(fragmentShader.includes(`#include <${seat}>`), `${name}: ${seat}`);
    }
  }
  const { fragmentShader } = written(farTile, 2);
  assert.ok(fragmentShader.includes('#include <map_fragment>'));
});

test('먼 벽의 창 불빛은 두 단계 모두 화소가 지나는 칸 수로 평균을 낸다', () => {
  for (const stage of [1, 2]) {
    const skin = written(farSkin({}, library), stage).fragmentShader, plain = written(farPlain(unread), stage).fragmentShader;
    assert.match(skin, /merged\(cells\)/);
    assert.match(skin, /merged\(vec2\(cells\.x \/ 3\., cells\.y\)\)/);
    assert.match(skin, /sheetLit\(lampAt, /);
    assert.match(plain, /merged\(foot \/ vec2\(25\., 42\.\)\)/);
    for (const shader of [skin, plain]) assert.match(shader, /roomLit\(tenant, blur\)/);
  }
});

test('창 유리는 polygonOffset 으로 같은 깊이의 벽보다 앞에 선다', () => {
  const glass = glassMaterial();
  assert.deepEqual([glass.polygonOffset, glass.polygonOffsetFactor, glass.polygonOffsetUnits], [true, -1, -1]);
  glass.dispose();
});

test('저녁 창은 가까운 벽과 같은 번호로 켜진다', async () => {
  const near = await readFile(new URL('./world-real/factory/facade-skin.js', import.meta.url), 'utf8');
  const lit = /step\(\.52, fract\(tenant \* 7\.3\)\)/;
  assert.match(near, lit);
  for (const stage of [1, 2]) for (const paint of [farSkin({}, library), farPlain(unread)]) assert.match(written(paint, stage).fragmentShader, lit);
});
