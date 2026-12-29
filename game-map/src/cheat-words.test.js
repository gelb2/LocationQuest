import assert from 'node:assert/strict';
import test from 'node:test';
import { shaderWords } from './cheat/parts/words.js';

test('옮긴 셰이더의 half 와 float 를 이름마다 한 번 세고, 주지 않는 웹뷰면 까닭을 적는다', () => {
  const gl = { SHADER_TYPE: 1, FRAGMENT_SHADER: 2, getExtension: () => ({ getTranslatedShaderSource: shader => shader.made }), getAttachedShaders: program => program, getShaderParameter: shader => shader.type, getShaderSource: () => 'precision mediump float;', createShader: () => ({}), shaderSource(shader) { shader.made = 'half4 trial'; }, compileShader() {}, deleteShader() {} };
  const program = made => [{ type: 3, made: 'float x' }, { type: 2, made }];
  assert.deepEqual(shaderWords(gl, [{ name: 'Wall', program: program('#include <metal_stdlib>\nhalf4 a; half b; float2 c; halfway') }, { name: 'Wall', program: program('float') }, { name: '', program: program('half') }]),
    { Wall: { half: 2, float: 1, mediump: 1, letters: 58, metal: true }, 'mediump 시험': { half: 1, float: 0, mediump: 1, letters: 11, metal: false, text: 'half4 trial' } });
  assert.deepEqual(Object.keys(shaderWords({ getExtension: () => null }, [])), ['none']);
});
