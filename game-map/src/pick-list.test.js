// 정본: [고르기](../../design/UI-CANON.md#고르기)
import assert from 'node:assert/strict';
import test from 'node:test';

class Element extends EventTarget {
  children = []; attrs = {}; hidden = false; own = ''; offsetHeight = 44; clientHeight = 132; scrollTop = 0;
  get textContent() { return this.own; } set textContent(text) { this.own = String(text); }
  get offsetTop() { return 44 * (this.parent?.children.indexOf(this) ?? 0); }
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  prepend(...nodes) { for (const node of nodes) node.parent = this; this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(key, value) { this.attrs[key] = String(value); }
  removeAttribute(key) { delete this.attrs[key]; }
  toggleAttribute(key, on) { if (on) this.attrs[key] = ''; else delete this.attrs[key]; }
  contains(node) { return node === this || this.children.some(child => child.contains(node)); }
  closest() { return this.attrs.role === 'option' ? this : null; }
  focus() { this.focused = true; }
}
const page = new EventTarget();
Object.assign(globalThis, { document: { createElement: () => new Element() }, addEventListener: page.addEventListener.bind(page) });
const { pickList } = await import('./pick-list.js');

function open() {
  const picked = [];
  const list = pickList({ label: '지도 구역', value: 'b', items: [['a', 'Alpha'], ['b', 'Beta'], ['c', 'Gamma'], ['d', 'Delta'], ['e', 'Echo']], change: value => picked.push(value) });
  const [now, rows] = list.children;
  // 열린 동안의 키는 창 전체 듣기가 받고, 닫혀 있으면 단추가 받는다.
  const press = (code, key = code) => {
    const event = Object.defineProperty(Object.assign(new Event('keydown', { cancelable: true }), { code, key }), 'target', { value: now });
    if (now.attrs['aria-expanded'] === 'true') page.dispatchEvent(event); else list.key(event);
    return event.defaultPrevented;
  };
  const point = (type, node, to = page) => to.dispatchEvent(Object.defineProperty(new Event(type), 'target', { value: node }));
  const marked = () => rows.children.find(row => row.id === now.attrs['aria-activedescendant'])?.textContent;
  return { list, now, rows, picked, press, point, marked };
}

test('고른 이름을 보이고 누르면 펼친다. 밖을 누르면 고르지 않고 닫힌다', () => {
  const { list, now, rows, picked, point } = open();
  assert.equal(now.children[0].textContent, 'Beta');
  assert.deepEqual([now.attrs.role, rows.attrs.role, now.attrs['aria-label'], now.attrs['aria-expanded'], rows.hidden], ['combobox', 'listbox', '지도 구역', 'false', true]);
  now.dispatchEvent(new Event('click'));
  assert.deepEqual([now.attrs['aria-expanded'], rows.hidden], ['true', false]);
  assert.deepEqual(rows.children.map(row => row.attrs['aria-selected']), ['false', 'true', 'false', 'false', 'false']);
  point('pointerdown', rows.children[3]);
  assert.equal(rows.hidden, false, '목록 안을 밀면 닫혔다');
  point('pointerdown', new Element());
  assert.equal(rows.hidden, true);
  assert.deepEqual([picked, list.value], [[], 'b']);
});

test('줄을 누르면 한 번 바꾸고 닫는다. 같은 줄은 바꾸지 않는다', () => {
  const { list, now, rows, picked, point } = open();
  list.open(true); point('click', rows.children[2], rows);
  assert.deepEqual([picked, list.value, rows.hidden, now.children[0].textContent], [['c'], 'c', true, 'Gamma']);
  list.open(true); point('click', rows.children[2], rows);
  assert.deepEqual([picked, rows.hidden], [['c'], true]);
});

test('키보드로 펴고 옮기고 고르고, Esc는 고르지 않고 닫으며, 첫 글자로 찾는다', () => {
  const { rows, picked, press, marked } = open();
  assert.equal(press('ArrowDown'), true);
  assert.equal(marked(), 'Beta');
  press('ArrowDown'); assert.equal(marked(), 'Gamma');
  press('End'); assert.equal(marked(), 'Echo');
  assert.equal(rows.scrollTop, 88, '고른 줄이 목록 밖에 있다');
  press('ArrowDown'); assert.equal(marked(), 'Echo');
  press('Home'); assert.equal(marked(), 'Alpha');
  press('KeyD', 'd'); assert.equal(marked(), 'Delta');
  press('Escape');
  assert.deepEqual([rows.hidden, picked], [true, []]);
  assert.equal(press('Escape'), false, '닫힌 목록이 창의 Esc를 가로챘다');
  press('Enter'); press('KeyA', 'a'); press('Enter');
  assert.deepEqual([rows.hidden, picked], [true, ['a']]);
  press('Space');
  assert.equal(press('Tab'), false);
  assert.equal(rows.hidden, true);
});

test('줄을 바꿔도 고른 값이 남고, 화면이 부르는 이름은 고른 값을 바꾸지 않는다', () => {
  const { list, now, rows, picked, point } = open();
  list.items = [['b', 'Beta 2'], ['z', 'Zeta']];
  assert.deepEqual([list.value, now.children[0].textContent, rows.children.length], ['b', 'Beta 2', 2]);
  list.call('을지로3가');
  assert.deepEqual([list.value, now.children[0].textContent], ['b', '을지로3가']);
  list.focus();
  assert.equal(now.focused, true);
  // 지도를 옮겨 다른 이름이 보이면 고른 줄로 다시 돌아갈 수 있다.
  list.open(true); point('click', rows.children[0], rows);
  assert.deepEqual([picked, now.children[0].textContent], [['b'], 'Beta 2']);
});
