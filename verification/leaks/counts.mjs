// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 살아 있는 객체를 종류별로 세고, three의 재질·그림·형상과 Map·Set은 만든 자리까지, 고정 풀은 빌린 자리까지 적는다. 게임 모듈을 가져오기 전에 이 파일을 먼저 가져온다.
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';

const v8 = createRequire(import.meta.url)('node:v8'), Table = Map, Bag = Set;
const watched = ['Material', 'BufferGeometry', 'Texture', 'Map', 'Set'];
const alive = Object.fromEntries(watched.map(kind => [kind, []]));
Error.stackTraceLimit = 14;

/** 부른 자리를 게임 코드의 파일과 줄로 줄인다. */
function whence(depth) {
  return new Error().stack.split('\n').filter(line => /\/src\//.test(line)).slice(0, depth)
    .map(line => line.trim().replace(/^at (async )?/, '').replace(/\(?file:.*\/src\//, '(').replace(/:\d+\)?$/, ')')).join(' < ');
}
globalThis.__born = (kind, made) => {
  const at = whence(3);
  if (!at) return;
  const row = { ref: new WeakRef(made), at, disposed: false };
  alive[kind].push(row);
  made.addEventListener?.('dispose', () => { row.disposed = true; });
};
// 게임 코드가 만드는 Map과 Set도 만든 자리를 적는다. 만들어지는 것은 원래의 Map과 Set이다.
for (const kind of ['Map', 'Set']) globalThis[kind] = new Proxy(globalThis[kind], {
  construct(target, given, asked) {
    const made = Reflect.construct(target, given, asked === globalThis[kind] ? target : asked);
    globalThis.__born(kind, made);
    return made;
  },
});
// 생성자가 자기 종류를 적는 줄 뒤에 기록을 끼운다.
registerHooks({
  load(url, context, next) {
    if (!/three\/build\/three\.core\.js$/.test(url)) return next(url, context);
    const source = readFileSync(new URL(url), 'utf8').replace(/this\.is(Material|BufferGeometry|Texture) = true;/g, '$& globalThis.__born?.("$1", this);');
    return { shortCircuit: true, format: 'module', source };
  },
});

const THREE = await import('three');
const kinds = Object.entries({
  ...Object.fromEntries(['Mesh', 'InstancedMesh', 'Group', 'BufferGeometry', 'BufferAttribute', 'Material', 'Texture'].map(name => [name, THREE[name]])),
  Map: Table, Set: Bag, Array, Function, Promise, AbortController, ArrayBuffer,
});

/** 쓰레기를 치운 뒤 살아 있는 수. */
export const census = () => Object.fromEntries(kinds.map(([name, kind]) => [name, v8.queryObjects(kind, { format: 'count' })]));

/** 살아 있는 재질·그림·형상·Map·Set을 이름과 만든 자리로 묶은 수. */
export function places() {
  const found = new Table();
  for (const kind of watched) alive[kind] = alive[kind].filter(({ ref, at, disposed }) => {
    const made = ref.deref();
    if (!made) return false;
    const key = `${kind} ${made.name || made.type || ''}${disposed ? ' (해제한 뒤에도 붙들림)' : ''} | ${at}`;
    found.set(key, (found.get(key) ?? 0) + 1);
    return true;
  });
  return found;
}

const pools = new Map();
/** 이 뒤로 빌리는 고정 풀을 처음 빌린 자리로 적는다. */
export async function watchPools() {
  const { ReusePool } = await import('../../game-mode/src/reuse-pool.js'), { dequeue } = ReusePool.prototype;
  ReusePool.prototype.dequeue = function () {
    if (!pools.has(this)) pools.set(this, whence(2));
    return dequeue.call(this);
  };
}
/** 풀마다 지금 빌려 간 수, 크기, 넘친 횟수. */
export const lent = () => [...pools].map(([pool, at]) => ({ at, active: pool.active, size: pool.items.length, overflow: pool.overflow }));

const listeners = new Map();
/** 이벤트 수신기를 붙이고 뗀 수를 대상과 종류로 센다. */
export function listening(target, name) {
  if (!target || target.__listening) return target;
  target.__listening = true;
  target.addEventListener = (kind, work, options) => {
    const key = name + ' ' + kind;
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(work);
    options?.signal?.addEventListener('abort', () => listeners.get(key).delete(work), { once: true });
  };
  target.removeEventListener = (kind, work) => listeners.get(name + ' ' + kind)?.delete(work);
  return target;
}
export const heard = () => new Map([...listeners].map(([key, works]) => ['수신기 ' + key, works.size]));
