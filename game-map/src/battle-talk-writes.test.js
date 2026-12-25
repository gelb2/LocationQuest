// 정본: [전차 위 말풍선](../../game-mode/README.md#전차-위-말풍선)
import test from 'node:test';
import assert from 'node:assert/strict';

let writes = 0;
function element() {
  const attributes = new Map(), children = [];
  return {
    children, style: { setProperty() {} }, offsetWidth: 100, offsetHeight: 40,
    dataset: new Proxy({}, { set: (_, key, value) => { writes++; attributes.set('data-' + key, String(value)); return true; } }),
    get hidden() { return attributes.has('hidden'); },
    set hidden(on) { this.toggleAttribute('hidden', on); },
    append: (...added) => children.push(...added),
    setAttribute: (name, value) => { writes++; attributes.set(name, value); },
    removeAttribute: name => { writes++; attributes.delete(name); },
    toggleAttribute: (name, on) => { writes++; if (on) attributes.set(name, ''); else attributes.delete(name); },
    getAttribute: name => attributes.get(name) ?? null,
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
  };
}
const words = text => { let data = text; return { get data() { return data; }, set data(value) { writes++; data = value; } }; };

test('말풍선은 달라진 줄과 표시만 고친다', async () => {
  const hud = element();
  Object.assign(globalThis, {
    document: { createElement: element, createElementNS: element, createTextNode: words, getElementById: () => hud, querySelector: () => null, querySelectorAll: () => [], body: element() },
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {},
  });
  const { slots, talkBubble } = await import('./battle/argos/talk-bubble.js');
  const bubble = talkBubble(), [root] = hud.children, [title, ...rows] = root.children, marks = title.children[1].children;
  const page = (text, index) => bubble.open('기록', { who: 'USER ', text }, index, 3);
  page('가나다\n라마바', 0);
  assert.deepEqual(rows.map(row => row.hidden), Array.from({ length: slots.rows }, (_, i) => i > 1));
  assert.deepEqual(marks.map(mark => mark.hidden), Array.from({ length: slots.pips }, (_, i) => i > 2));
  bubble.text(5, 1, true);
  assert.equal(rows[0].getAttribute('data-age'), '1');
  assert.equal(rows[1].getAttribute('data-cursor'), '');
  writes = 0;
  bubble.text(5, 1, true);
  assert.equal(writes, 0, '같은 글자까지 읽는 장');
  page('가나다\n사아자', 1);
  assert.equal(marks[1].getAttribute('data-read'), '');
  assert.equal(rows[0].getAttribute('data-age'), null);
  assert.equal(rows[1].getAttribute('data-cursor'), null);
  // 진행 표시 하나, 나이 하나, 커서 하나, 두 줄의 글과 말풍선 자신.
  assert.ok(writes <= 9, String(writes));
});
