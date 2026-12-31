// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 지도 화면과 전투, 전차 시안은 한 페이지에 놓인다. 전투 준비는 탐색 중에 끝나고, 그때 전투의 CSS와 처리기가 함께 들어온다.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url), read = path => readFileSync(new URL(path, root), 'utf8');
/** 가장 바깥 쉼표에서만 나눈다. */
function split(list) {
  const out = ['']; let deep = 0;
  for (const c of list) { if ('(['.includes(c)) deep++; if (')]'.includes(c)) deep--; if (c === ',' && !deep) out.push(''); else out[out.length - 1] += c; }
  return out.map(each => each.trim()).filter(Boolean);
}
function selectors(css) {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  return [...plain.matchAll(/([^{};]+)\{/g)].map(([, at]) => at.trim()).filter(at => !at.startsWith('@')).flatMap(split);
}

test('전투와 함께 들어오는 CSS는 요소 이름만으로 지도 화면의 단추와 글을 바꾸지 않는다', () => {
  const styles = ['game-mode/style.css', ...readdirSync(new URL('game-map/src/battle/', root), { recursive: true }).filter(name => name.endsWith('.css')).map(name => 'game-map/src/battle/' + name)];
  assert.ok(styles.length > 5);
  const loose = styles.flatMap(path => selectors(read(path)).filter(at => {
    // 전투에서만, 시안 페이지에서만, 또는 이름이 있는 요소에만 닿으면 된다. body 에 적은 입력 방식은 탐색에서도 남는다.
    const named = at.replace(/\[data-(?:input|device|orient|panel)(?:=[^\]]*)?\]|:not\([^()]*\)/g, '');
    return !/[#.]|\[data-/.test(named);
  }).map(at => path.split('/').at(-1) + ' ' + at));
  assert.deepEqual(loose, []);
});

test('시안 페이지는 제 표지로 원본 모양을 지킨다', () => {
  assert.match(read('game-mode/index.html'), /<html [^>]*data-original[ >]/);
  const css = read('game-mode/style.css');
  for (const each of ['*', 'button', 'button:hover', 'button.active', 'button.fire']) {
    assert.ok(selectors(css).includes(`:where([data-original], body[data-battle], .argos-operation, .armory) ${each}`), each);
  }
});

test('탐색에서 마우스를 떼도 지도의 커서를 바꾸지 않는다', () => {
  const source = read('game-mode/src/input/pointer.js'), start = source.indexOf('function letGo(surface = canvas) {'), end = source.indexOf('\nconst release', start);
  assert.ok(start >= 0 && end > start);
  const canvas = { style: { cursor: '' } };
  const run = new Function('canvas', `let activeId = null, draggedMod = null, hoveredSlot = null, dragging = false, freeLook = false; ${source.slice(start, end)}
    return { letGo, hold() { activeId = 1; dragging = true; canvas.style.cursor = 'grabbing'; }, held: () => activeId !== null || dragging };`)(canvas);
  run.letGo();
  assert.equal(canvas.style.cursor, '');
  run.hold(); run.letGo();
  assert.equal(canvas.style.cursor, '');
  assert.equal(run.held(), false);
});

test('지도 페이지는 처음부터 끝까지 같은 어두운 바탕이고, 당겨도 새로고침되지 않는다', () => {
  // 무장고는 body 를 숨긴다. 그 뒤로 html 의 바탕이 보인다.
  const page = read('game-map/src/landscape.css').match(/^html \{([^}]*)\}/m)[1];
  assert.match(page, /background: #0e1416;/);
  assert.match(page, /overscroll-behavior: none;/);
});
