// 정본: [지도·게임 코드의 층](../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)
// 전투 화면의 기록 시험이 함께 쓰는 작은 가짜 문서. 적은 속성과 글, 붙이고 뗀 것, 그린 것을 차례대로 적는다.
import { createHash } from 'node:crypto';

let writes = [];
export const told = v => typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : v instanceof El ? v.path() : Array.isArray(v) ? `[${v.map(told).join()}]`
  : v && typeof v === 'object' ? `{${Object.entries(v).map(([key, each]) => key + ':' + told(each)).join()}}` : typeof v === 'function' ? '함수' : String(v);
export const wrote = (...a) => writes.push(a.map(told).join(' '));

/** 지난번에 거둔 뒤로 적은 것을 거둔다. `kept` 에 맞는 마지막 몇 줄은 그대로, 나머지는 해시로 준다. */
export function take(kept, most = 4) {
  const taken = writes;
  writes = [];
  return { taken, line: `${taken.length} ${createHash('sha256').update(taken.join('\n')).digest('hex').slice(0, 12)} ${taken.filter(each => kept.test(each)).slice(-most).join(' / ').slice(0, 260)}` };
}

/** 여러 줄을 짧은 글 하나로 줄인다. */
take.brief = lines => createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 12);

/** 화면 한 조각. 적은 속성과 듣는 일, 자식만 갖는다. */
export class El extends EventTarget {
  constructor(tag) {
    super();
    Object.assign(this, { tag, attributes: new Map(), childNodes: [], parent: null, text: '', heard: new Map() });
    const shown = name => new Proxy({}, { get: (at, key) => key === 'setProperty' ? (each, value) => wrote(this.path(), each, '=', value) : key === 'removeProperty' ? each => wrote(this.path(), each, '지움') : at[key], set: (at, key, value) => { if (at[key] !== value) wrote(this.path(), `${name}.${key}`, '=', value); at[key] = value; return true; }, deleteProperty: (at, key) => { wrote(this.path(), `${name}.${key} 지움`); return delete at[key]; } });
    this.dataset = shown('dataset'); this.style = shown('style');
    this.classList = { toggle: (name, on) => { const has = this.classes.has(name); if (has !== on) wrote(this.path(), 'class', name, on); this.classes[on ? 'add' : 'delete'](name); }, add: name => { if (!this.classes.has(name)) wrote(this.path(), 'class', name, true); this.classes.add(name); }, remove: name => { if (this.classes.delete(name)) wrote(this.path(), 'class', name, false); }, contains: name => this.classes.has(name) };
    this.classes = new Set();
    return new Proxy(this, {
      get: (at, key) => { const v = key === 'self' ? at : Reflect.get(at, key, at); return typeof v === 'function' ? v.bind(at) : v; },
      set: (at, key, value) => {
        if (key === 'textContent') { if (at.text !== value) wrote(at.path(), '글', JSON.stringify(value)); at.text = value; return true; }
        if (key === 'className') { at.classes = new Set(String(value).split(' ')); return true; }
        if (key === 'innerHTML') { at.parse(value); return true; }
        if (typeof value !== 'function' && at[key] !== value && !['parent'].includes(key)) wrote(at.path(), key, '=', value);
        return Reflect.set(at, key, value, at);
      },
    });
  }
  path() { return this.tag + (this.name ??= [...this.classes].slice(0, 1).map(each => '.' + each).join('') + Object.entries({ ...this.dataset }).slice(0, 1).map(([key, value]) => `[${key}=${value}]`).join('')); }
  get textContent() { return this.text; }
  get children() { return this.childNodes; }
  get firstElementChild() { return this.childNodes[0]; }
  get lastElementChild() { return this.childNodes.at(-1); }
  get isConnected() { return Boolean(this.parent); }
  get options() { return this.childNodes; }
  setAttribute(name, value) { if (this.attributes.get(name) !== value) wrote(this.path(), name, '=', value); this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { if (this.attributes.delete(name)) wrote(this.path(), name, '지움'); }
  put(nodes, at) { for (const node of nodes) { node.parent = this; this.childNodes.splice(at++, 0, node); } wrote(this.path(), '자식', this.childNodes.length); }
  hasAttribute(name) { return this.attributes.has(name); }
  toggleAttribute(name, on) { if (this.attributes.has(name) !== on) wrote(this.path(), name, on ? '켬' : '끔'); if (on) this.attributes.set(name, ''); else this.attributes.delete(name); }
  contains(node) { for (let up = node?.self ?? node; up; up = up.parent?.self ?? up.parent) if (up === this) return true; return false; }
  closest(sought) { for (let up = this; up; up = up.parent?.self) if (sought.split(',').some(part => up.is(part))) return up; return null; }
  focus() { wrote(this.path(), '초점'); }
  click() { wrote(this.path(), '눌러 줌'); }
  scrollIntoView() { wrote(this.path(), '보이게 밂'); }
  hasPointerCapture(id) { return this.captured === id; }
  releasePointerCapture(id) { this.captured = undefined; wrote(this.path(), '놓음', id); }
  append(...nodes) { this.put(nodes, this.childNodes.length); }
  replaceChildren(...nodes) { this.childNodes.length = 0; this.put(nodes, 0); }
  insertBefore(node, next) { this.put([node], this.childNodes.findIndex(each => each.self === next.self)); return node; }
  before(...nodes) { const list = this.parent.childNodes; this.parent.put(nodes, list.findIndex(node => node.self === this)); }
  remove() { wrote(this.path(), '뗌'); const list = this.parent?.childNodes, at = list?.findIndex(node => node.self === this) ?? -1; if (at >= 0) list.splice(at, 1); this.parent = null; }
  parse(html) {
    const stack = [this];
    for (const [, shut, tag, rest, text] of html.matchAll(/<(\/?)(\w+)([^>]*)>|([^<]+)/g)) {
      if (text) { if (text.trim()) stack.at(-1).text += text.trim(); continue; }
      if (shut) { stack.pop(); continue; }
      const el = new El(tag), it = el.self;
      for (const [, name, value = ''] of rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
        if (name === 'class') el.className = value;
        else if (name === 'hidden' || name === 'disabled') it[name] = true;
        else if (name.startsWith('data-')) it.dataset[name.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = value;
        else it.attributes.set(name, value);
      }
      it.parent = stack.at(-1); stack.at(-1).childNodes.push(el);
      if (!rest.endsWith('/') && !['input', 'br', 'img'].includes(tag)) stack.push(it);
    }
  }
  * all() { for (const node of this.childNodes) { yield node; yield* node.all(); } }
  is(part) { const asks = [...part.matchAll(/^(\w+)|\.([\w-]+)|\[data-([\w-]+)(?:=([\w-]+))?\]|#([\w-]+)/g)]; return asks.length > 0 && asks.every(([, tag, name, data, value, id]) => id ? this.id === id : tag ? this.tag === tag : name ? this.classes.has(name) : (held => value === undefined ? held !== undefined : held === value)(this.dataset[data.replace(/-(\w)/g, (_, c) => c.toUpperCase())])); }
  querySelectorAll(sought) { const parts = sought.split(' '); return [...this.all()].filter(node => { if (!node.is(parts.at(-1))) return false; let up = node.parent, i = parts.length - 2; while (i >= 0 && up) { if (up.is(parts[i])) i--; up = up.parent; } return i < 0; }); }
  querySelector(sought) { return this.querySelectorAll(sought)[0] ?? null; }
  showModal() { wrote(this.path(), '펼침'); }
  close() { wrote(this.path(), '닫음'); this.dispatchEvent(new Event('close')); }
  setPointerCapture(id) { this.captured = id; wrote(this.path(), '잡음', id); }
  /** 누른 것: 문서의 손짓 듣기, 자기 듣기의 차례. */
  send(type, more = {}) {
    const event = Object.assign(new Event(type, { cancelable: true }), more);
    for (let up = this.parent; up; up = up.parent) if (up.tag === 'dialog') up.dispatchEvent(Object.assign(new Event(type), more));
    this.dispatchEvent(event);
    return this['on' + type]?.(event);
  }
  press() { this.send('pointerdown', { button: 0, pointerId: 9 }); return this.disabled ? undefined : this.send('click'); }
}
export function canvasLayer(blank) {
  const kept = {};
  return new Proxy(kept, {
    get: (_, key) => key === 'measureText' ? value => ({ width: value.length * 7 })
      : key === 'createLinearGradient' ? (...at) => { wrote('그림', key, ...at); return { addColorStop: (...a) => wrote('그림 번짐', ...a) }; } : key === 'getImageData' ? () => ({ data: [20, 29, 27, blank ? 0 : 255] })
      : key in kept ? kept[key] : (...a) => { wrote('그림', key, ...a.map(v => v instanceof Path2D ? v.shape ?? '아이콘' : v)); },
    set: (_, key, value) => { wrote('그림', key, '=', value); kept[key] = value; return true; },
  });
}
