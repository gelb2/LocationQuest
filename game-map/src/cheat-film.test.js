import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openFilmActs } from './cheat/gate/film-acts.js';

/** 무엇을 어떤 재질로 어디에 그렸는지만 적는 그림 그리개. */
function stage() {
  const drawn = [], acts = new Set(), counts = {}, seen = { target: null };
  const film = openFilmActs({ getRenderTarget: () => seen.target }, acts, name => { counts[name] = (counts[name] ?? 0) + 1; });
  const pass = (name, material, target = null) => { seen.target = target; const mesh = { isMesh: true, material }; if (!film.handle(film.passOf(material), mesh, {}, each => drawn.push([each.material.name, target?.name]))) drawn.push([name, target?.name]); assert.equal(mesh.material, material, '재질을 되돌림'); };
  return { drawn, acts, counts, film, pass };
}
const material = (name, more) => ({ isShaderMaterial: true, name, uniforms: { picture: { value: name } }, ...more });

test('끈 단계는 처음 한 번만 비우고 그 뒤로는 그리지 않는다. 다시 켜면 그대로 그린다', () => {
  const { drawn, acts, counts, film, pass } = stage(), air = material('Film air'), target = { name: '공기' };
  pass('켬', air, target);
  acts.add('air'); film.changed();
  for (let i = 0; i < 3; i++) pass('켬', air, target);
  acts.delete('air'); film.changed();
  pass('켬', air, target);
  assert.deepEqual(drawn, [['켬', '공기'], ['lq-cheat blank', '공기'], ['켬', '공기']]);
  assert.equal(counts.air, 3);
});
test('화면 다듬기를 끄면 그린 그림을 그대로 옮긴다', () => {
  const { drawn, acts, pass } = stage();
  acts.add('finish');
  pass('켬', material('Film picture'));
  assert.deepEqual(drawn, [['lq-cheat copy', undefined]]);
});
test('가장자리 다듬기는 껐다가 되돌린다. 없던 재질에는 넣지 않는다', () => {
  const { acts, counts, film, pass } = stage(), own = material('Film picture', { defines: { EDGES: 1 } }), plain = material('Film picture', { defines: {} });
  acts.add('edges'); pass('켬', own); pass('켬', own);
  assert.deepEqual([own.defines, counts.edges], [{}, 2]);
  film.close();
  assert.deepEqual(own.defines, { EDGES: 1 });
  const other = stage();
  other.acts.add('edges'); other.pass('켬', plain);
  assert.deepEqual([plain.defines, other.counts.edges], [{}, undefined]);
});
