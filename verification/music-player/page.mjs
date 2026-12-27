// 정본: [음악 플레이어](../../design/BATTLE-CANON.md#음악-플레이어)
// 실제 플레이어를 붙이는 시험용 화면. 화면 요소, 소리 장치, 기기 저장소와 유튜브 응답만 대신한다.
import { registerHooks } from 'node:module';

/** 전역 값을 시험 동안만 바꾼다. */
export function give(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
}
export const shelf = (saved = {}) => {
  const values = new Map(Object.entries(saved));
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
};

/** 파일 저장소만 흉내 낸다. */
export function database(records, version = 1) {
  const later = run => { const request = {}; queueMicrotask(() => { request.result = run(); request.onsuccess?.(); }); return request; };
  const db = { version, objectStoreNames: { contains: () => true }, close() {},
    transaction() {
      const transaction = { objectStore: () => ({
        count: () => later(() => records.size),
        getAll: () => later(() => [...records.values()]),
        put: record => later(() => records.set(record.id, record)),
        delete: id => later(() => records.delete(id))
      }) };
      setImmediate(() => transaction.oncomplete());
      return transaction;
    } };
  return { open: () => later(() => db) };
}

export class Element extends EventTarget {
  children = [];
  dataset = {};
  style = { setProperty() {}, removeProperty() {} };
  nodes = new Map();
  get firstElementChild() { return this.children[0]; }
  append(...items) { for (const item of items) item.parent = this; this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  remove() { this.removed = true; if (this.parent) this.parent.children = this.parent.children.filter(each => each !== this); }
  setAttribute(name, value) { this[name] = value; }
  getAttribute(name) { return this[name] ?? null; }
  hasAttribute(name) { return name in this; }
  toggleAttribute(name, on) { if (on) this[name] = ''; else delete this[name]; }
  focus() {}
  getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, width: 304, height: 243 }; }
  querySelector(selector) {
    if (!this.nodes.has(selector)) {
      const node = new Element();
      if (selector === '.music-times') node.append(new Element(), new Element());
      this.nodes.set(selector, node);
    }
    return this.nodes.get(selector);
  }
}
export const click = node => node.dispatchEvent(new Event('click'));
export const settle = () => new Promise(done => setImmediate(done));

/** 곡 목록에 유튜브 곡 둘을 더한다. 뒤의 것은 끝이 없는 방송이다. 플레이어를 처음 읽기 전에 부른다. */
export function withFrames(tracks) {
  const list = [...tracks, { title: '시험 영상 곡', videoId: 'tDetWO0yhhQ' }, { title: '시험 방송', videoId: 'rFZHOHl-L8A', live: true, first: 'explore' }];
  const url = 'data:application/json,' + encodeURIComponent(JSON.stringify(list));
  registerHooks({ resolve: (id, context, next) => id.endsWith('/music-tracks.json') ? { shortCircuit: true, url, importAttributes: context.importAttributes } : next(id, context) });
  return list;
}

/** 실제 플레이어를 붙인다. 화면 요소, 소리 장치, 유튜브 응답만 대신한다. */
export async function player(t, { saved = {}, records = new Map(), indexedDB = database(records), bounded = false, recovery } = {}) {
  const hook = registerHooks({ resolve(id, context, next) {
    if (id === './music-player.css') return { shortCircuit: true, url: 'data:text/javascript,export {}' };
    return next(id, context);
  } });
  const { mountMusicPlayer } = await import('../../game-mode/src/ui/music-player.js').finally(() => hook.deregister());
  const window = Object.assign(new EventTarget(), {}), frames = [], audios = [], storage = shelf(saved);
  window.AudioContext = class { state = 'running'; destination = {}; currentTime = 0;
    addEventListener() {} async resume() { this.state = 'running'; } async suspend() { this.state = 'suspended'; }
    createGain() { return { gain: { value: 1 }, connect: to => to }; }
    createMediaElementSource() { return { connect: to => to }; }
  };
  const document = Object.assign(new EventTarget(), { hidden: false, body: new Element(), createElement(name) {
    const node = new Element();
    node.tag = name;
    if (name === 'iframe') {
      node.commands = [];
      node.contentWindow = { postMessage: data => node.commands.push(JSON.parse(data)) };
      frames.push(node);
    }
    if (name === 'audio') {
      Object.assign(node, { paused: true, ended: false, currentTime: 0, canPlayType: () => '', load() {}, removeAttribute() { delete this.src; },
        play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; } });
      audios.push(node);
    }
    return node;
  } });
  give(t, { window, document, addEventListener: window.addEventListener.bind(window), location: { origin: 'https://example.invalid' },
    localStorage: storage, indexedDB, matchMedia: () => ({ matches: false }), innerWidth: 1280, innerHeight: 720 });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const home = new Element(), mounted = mountMusicPlayer(home, { collapsed: true, bounded, recovery });
  await settle(); await settle();
  const { dock, key } = mounted;
  const list = dock.querySelector('.music-list'), title = dock.querySelector('.music-title');
  const rows = () => list.children.filter(row => row.className !== 'music-add');
  const adding = list.children.find(row => row.className === 'music-add'), form = adding.children[2];
  const paste = address => { form.children[0].value = address; form.dispatchEvent(new Event('submit', { cancelable: true })); };
  const press = action => { dock.closest = () => ({ dataset: { do: action } }); click(dock); };
  const tell = (event, info, frame = frames.at(-1)) => window.dispatchEvent(Object.assign(new Event('message'), {
    source: frame.contentWindow, origin: 'https://www.youtube.com', data: JSON.stringify({ event, info })
  }));
  const sent = (func, frame = frames.at(-1)) => frame.commands.filter(command => command.func === func);
  /** 전투에 들어가거나 나간다. */
  const enter = on => { if (on) document.body['data-battle'] = ''; else delete document.body['data-battle']; };
  return { ...mounted, enter, key, dock, list, title, rows, adding, form, paste, press, tell, sent, frames, audios, storage, records, note: dock.querySelector('.music-status') };
}
