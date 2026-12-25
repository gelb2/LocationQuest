import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

// three.js 는 saturate, pow2, PI 를 common 조각과 톤 매핑 조각에만 적어 둔다. 톤 매핑 조각은 화면에 바로 그릴 때만 붙는다.
// 직접 쓴 셰이더가 이 이름을 그냥 쓰면 화면에서는 돌고, 로딩에서 보이지 않는 곳에 그릴 때만 컴파일이 실패해 전투 준비가 통째로 멈춘다.
const borrowed = /\b(?:saturate|pow2|pow3|pow4|average|max3)\s*\(|\b(?:PI|PI2|EPSILON|RECIPROCAL_PI)\b/;
const files = ['world-real', 'battle', 'mapped'].flatMap(folder => readdirSync(new URL(folder, import.meta.url), { recursive: true })
  .filter(name => name.endsWith('.js') && !name.endsWith('.test.js')).map(name => folder + '/' + name));

test('직접 쓴 셰이더는 three.js 조각에만 있는 이름을 그냥 쓰지 않는다', () => {
  let shaders = 0;
  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    if (!/new (?:THREE\.)?(?:Raw)?ShaderMaterial\(/.test(source) || source.includes('#include <common>')) continue;
    for (const [text] of source.matchAll(/`[^`]*`/g)) {
      if (!/gl_FragColor|gl_Position|uniform /.test(text)) continue;
      shaders++;
      assert.equal(text.match(borrowed)?.[0], undefined, file);
    }
  }
  assert.ok(shaders > 8, '살핀 셰이더 ' + shaders + '개');
});
