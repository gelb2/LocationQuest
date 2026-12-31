// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 화면 코드를 node 에서 돌릴 작은 문서. 실제 index.html 과 boot.inc 를 읽어 들이고, 바뀐 모양을 글자로 낸다.
export class Event {
  constructor(type, init = {}) { Object.assign(this, { bubbles: false, detail: undefined, button: 0 }, init, { type, defaultPrevented: false, stopped: false }); }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
}
export class Target {
  heard = [];
  addEventListener(type, run, options) {
    const { once, signal, capture } = typeof options === 'object' && options || {};
    if (signal?.aborted || this.heard.some(one => one.type === type && one.run === run)) return;
    const one = { type, run, once, capture };
    this.heard.push(one);
    signal?.addEventListener('abort', () => { this.heard = this.heard.filter(kept => kept !== one); }, { once: true });
  }
  removeEventListener(type, run) { this.heard = this.heard.filter(one => one.type !== type || one.run !== run); }
  dispatchEvent(event) {
    event.target ??= this;
    for (let at = this; at && !event.stopped; at = event.bubbles ? at.parent : undefined) {
      event.currentTarget = at;
      at['on' + event.type]?.(event);
      for (const one of [...at.heard]) if (one.type === event.type) { if (one.once) at.heard = at.heard.filter(kept => kept !== one); one.run.call(at, event); }
    }
    return !event.defaultPrevented;
  }
}

const empty = new Set(['meta', 'link', 'img', 'source', 'path', 'circle', 'input', 'br']);
const plainText = text => text.replaceAll('&amp;', '&');
const camel = name => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), kebab = name => name.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());

/** `tag#id.class[name=value]:not(...)` 하나를 맞춰 본다. */
function fits(node, simple) {
  let rest = simple;
  for (const [, inner] of simple.matchAll(/:not\(([^)]*)\)/g)) if (fits(node, inner)) return false;
  rest = rest.replace(/:not\([^)]*\)/g, '');
  for (const [part, name, , value] of rest.matchAll(/\[([\w-]+)(=["']?([^\]"']*)["']?)?\]/g)) if (!node.attributes.has(name) || part.includes('=') && node.attributes.get(name) !== value) return false;
  rest = rest.replace(/\[[^\]]*\]/g, '');
  for (const [part] of rest.matchAll(/[#.]?[\w-]+/g)) {
    if (part[0] === '#' ? node.id !== part.slice(1) : part[0] === '.' ? !node.classList.contains(part.slice(1)) : node.tag !== part) return false;
  }
  return true;
}
const chains = selector => selector.split(',').map(one => one.trim().split(/\s+/));
function matches(node, chain) {
  if (!fits(node, chain.at(-1))) return false;
  let left = chain.length - 2;
  for (let up = node.parent; up && left >= 0; up = up.parent) if (up.tag && fits(up, chain[left])) left--;
  return left < 0;
}

export class Node extends Target {
  parent; children_ = [];
  get root() { return this.parent ? this.parent.root : this; }
  get isConnected() { return this.root.isDocument === true; }
  get parentElement() { return this.parent; }
  get children() { return this.children_.filter(one => one instanceof Element); }
  get childNodes() { return this.children_; }
  get firstElementChild() { return this.children[0] ?? null; }
  put(at, nodes) {
    const made = nodes.map(one => one instanceof Node ? one : Object.assign(new Node(), { text: String(one) }));
    for (const one of made) one.remove();
    at = Math.min(at, this.children_.length);
    this.children_.splice(at, 0, ...made);
    for (const one of made) one.parent = this;
  }
  append(...nodes) { this.put(this.children_.length, nodes); }
  prepend(...nodes) { this.put(0, nodes); }
  replaceChildren(...nodes) { for (const one of [...this.children_]) one.remove(); this.append(...nodes); }
  remove() { if (this.parent) { this.parent.children_ = this.parent.children_.filter(one => one !== this); this.parent = undefined; } }
  insertBefore(node, next) { this.put(next ? this.children_.indexOf(next) : this.children_.length, [node]); return node; }
  before(...nodes) { this.parent.put(this.parent.children_.indexOf(this), nodes); }
  after(...nodes) { this.parent.put(this.parent.children_.indexOf(this) + 1, nodes); }
  replaceWith(...nodes) { this.before(...nodes); this.remove(); }
  contains(node) { for (let at = node; at; at = at.parent) if (at === this) return true; return false; }
  *walk() { for (const one of this.children) { yield one; yield* one.walk(); } }
  querySelectorAll(selector) { const all = chains(selector); return [...this.walk()].filter(node => all.some(chain => matches(node, chain))); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  getElementById(id) { return [...this.walk()].find(node => node.id === id) ?? null; }
  get textContent() { return this.text ?? this.children_.map(one => one.textContent).join(''); }
  set textContent(text) { this.replaceChildren(...String(text) ? [String(text)] : []); }
}

export class Element extends Node {
  attributes = new Map(); css = new Map(); clientWidth = 1280; clientHeight = 720;
  constructor(tag) {
    super(); this.tag = tag;
    this.dataset = new Proxy({}, {
      get: (_, name) => typeof name === 'string' ? this.attributes.get('data-' + kebab(name)) : undefined, has: (_, name) => this.attributes.has('data-' + kebab(name)),
      set: (_, name, value) => { this.attributes.set('data-' + kebab(name), String(value)); return true; }, deleteProperty: (_, name) => { this.attributes.delete('data-' + kebab(name)); return true; },
    });
    this.style = new Proxy({ setProperty: (name, value) => { this.css.set(name, String(value)); }, getPropertyValue: name => this.css.get(name) ?? '', removeProperty: name => { this.css.delete(name); } }, {
      get: (own, name) => own[name] ?? this.css.get(name) ?? '', set: (_, name, value) => { this.css.set(name, String(value)); return true; },
    });
    const words = () => (this.attributes.get('class') ?? '').split(' ').filter(Boolean), write = list => { if (list.length) this.attributes.set('class', list.join(' ')); else this.attributes.delete('class'); };
    this.classList = {
      contains: name => words().includes(name), add: (...names) => write([...new Set([...words(), ...names])]), remove: (...names) => write(words().filter(name => !names.includes(name))),
      toggle: (name, on = !words().includes(name)) => { this.classList[on ? 'add' : 'remove'](name); return on; },
    };
    if (tag === 'template') this.content = new Node();
  }
  get localName() { return this.tag; }
  get tagName() { return this.tag.toUpperCase(); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  removeAttribute(name) { this.attributes.delete(name); }
  hasAttribute(name) { return this.attributes.has(name); }
  toggleAttribute(name, on = !this.attributes.has(name)) { if (on) this.attributes.set(name, ''); else this.attributes.delete(name); return on; }
  closest(selector) { const all = chains(selector); for (let at = this; at?.tag; at = at.parent) if (all.some(chain => matches(at, chain))) return at; return null; }
  matches(selector) { return chains(selector).some(chain => matches(this, chain)); }
  cloneNode(deep) { const made = new Element(this.tag); for (const [name, value] of this.attributes) made.attributes.set(name, value); if (deep) made.append(...this.children_.map(one => one.cloneNode?.(true) ?? one.text)); return made; }
  set innerHTML(html) { this.replaceChildren(...read(html)); }
  get innerHTML() { return this.children_.map(one => draw(one)).join(''); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }; }
  focus() { this.root.activeElement = this; }
  blur() {}
  click() { if (!this.disabled) this.dispatchEvent(new Event('click', { bubbles: true })); }
  show() { this.open = true; }
  showModal() { this.open = true; }
  close() { if (this.open) { this.open = false; this.dispatchEvent(new Event('close')); } }
  decode() { return Promise.resolve(); }
}
for (const name of ['id', 'type', 'href', 'rel', 'title', 'src']) Object.defineProperty(Element.prototype, name, { get() { return this.attributes.get(name) ?? ''; }, set(value) { this.attributes.set(name, String(value)); } });
Object.defineProperty(Element.prototype, 'className', { get() { return this.attributes.get('class') ?? ''; }, set(value) { this.attributes.set('class', String(value)); } });
for (const name of ['hidden', 'disabled', 'inert', 'open']) Object.defineProperty(Element.prototype, name, { get() { return this.attributes.has(name); }, set(value) { if (typeof value === 'function') Object.defineProperty(this, name, { value, configurable: true }); else this.toggleAttribute(name, Boolean(value)); } });

/** 여는 태그·닫는 태그·글자만 있는 문서를 마디로 읽는다. */
export function read(html) {
  const top = new Node(), open = [top];
  for (const [part, close, tag, rest] of html.replace(/<!--.*?-->|<!doctype[^>]*>/gis, '').matchAll(/<(\/?)([a-z][\w-]*)((?:\s+[^\s=>\/]+(?:="[^"]*")?)*)\s*\/?>|[^<]+/gi)) {
    const into = open.at(-1).content ?? open.at(-1);
    if (!tag) { if (part.trim()) into.append(plainText(part)); continue; }
    if (close) { open.length = open.findLastIndex(node => node.tag === tag.toLowerCase()); continue; }
    const node = new Element(tag.toLowerCase());
    for (const [, name, value] of (rest ?? '').matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) node.attributes.set(name, plainText(value ?? ''));
    into.append(node);
    if (!empty.has(node.tag) && !part.endsWith('/>')) open.push(node);
  }
  return [...top.children_];
}
/** 속성은 이름 차례로, 자식은 놓인 차례로 적는다. */
export function draw(node) {
  if (!node.tag) return node.text ?? node.children_.map(draw).join('');
  const marks = [...node.attributes].sort(([a], [b]) => a < b ? -1 : 1).map(([name, value]) => ` ${name}="${value}"`).join(''), css = [...node.css].map(pair => pair.join(':')).join(';');
  return `<${node.tag}${marks}${css && ` style="${css}"`}>${node.children_.map(draw).join('')}</${node.tag}>`;
}
export function openDocument(html) {
  const document = new Node();
  document.isDocument = true; document.hidden = false; document.cookie = ''; document.append(...read(html));
  document.createElement = tag => new Element(tag);
  document.importNode = (node, deep) => node.cloneNode(deep);
  document.documentElement = document.querySelector('html'); document.head = document.querySelector('head'); document.body = document.querySelector('body'); document.activeElement = document.body;
  Object.defineProperty(document, 'title', { get: () => document.querySelector('title').textContent, set: text => { document.querySelector('title').textContent = text; } });
  return document;
}
