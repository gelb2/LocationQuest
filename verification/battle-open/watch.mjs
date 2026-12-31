// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 전투 조립(battle/index.js 와 거기서 나눈 파일)이 다른 모듈을 부른 차례와 건넨 값, 적어 넣은 값을 적는다. 조립이 가져오는 모듈만 막으로 싸고, 그 모듈끼리는 진짜를 그대로 쓴다.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import ts from 'typescript';
import { stands } from './open.mjs';

/** 조립 파일. `createBattle` 을 나누면 새 파일을 여기에 더한다. 조립 파일끼리 부르는 일은 적지 않으므로 나누기 전후의 기록이 같아야 한다. */
const assembly = /\/game-map\/src\/battle\/(index|rehearsal|session-step)\.js$/;
const lines = [], names = new WeakMap(), covers = new WeakMap(), reals = new WeakMap();
/** 조립이 다른 모듈에 건넨 함수. 이름 → 함수. */
export const handed = new Map();
export const take = () => lines.splice(0);
export const say = line => { lines.push(line); };

const three = value => value.isObject3D || value.isMaterial || value.isBufferGeometry || value.isTexture || value.isVector3 || value.isVector4 || value.isQuaternion || value.isMatrix4 || value.isColor;
const raw = value => reals.get(value) ?? value;
const literal = value => value !== null && typeof value === 'object' && value[Symbol.toStringTag] !== 'Module' && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

export function plain(value, deep = 0) {
  if (typeof value === 'number') return String(+value.toFixed(4));
  if (typeof value === 'string') return value.length > 90 ? value.slice(0, 90) + '…' : value;
  if (value === null || value === undefined || typeof value !== 'object' && typeof value !== 'function') return String(value);
  const real = raw(value);
  if (names.has(real)) return names.get(real);
  if (stands.has(real)) return '대역';
  if (typeof real === 'function') return 'ƒ';
  if (real.isVector3) return `(${real.toArray().map(n => plain(n))})`;
  if (three(real)) return `${real.type ?? real.constructor.name}${real.name && ' ' + real.name}`;
  if (real instanceof Error) return '오류 ' + real.message;
  if (ArrayBuffer.isView(real)) return `${real.constructor.name} ${real.length}`;
  if (real instanceof Map || real instanceof Set) return `${real.constructor.name} ${real.size}`;
  if (real[Symbol.toStringTag] === 'Module') return '모듈';
  if (deep > 2) return '…';
  if (Array.isArray(real)) return `[${real.length > 8 ? real.length + '개 ' : ''}${real.slice(0, 8).map(one => plain(one, deep + 1))}]`;
  return literal(real) ? `{${Object.keys(real).map(key => key + ':' + plain(real[key], deep + 1))}}` : real.constructor?.name ?? '물건';
}

/** 조립이 건네는 값에서 막을 벗기고, 함수는 불릴 때 적게 감싼다. */
function give(value, name, deep = 0) {
  const real = raw(value);
  if (real !== value || stands.has(value)) return real;
  if (typeof value === 'function') {
    if (names.has(value) || /^class\b/.test(Function.prototype.toString.call(value))) return value;
    if (covers.has(value)) { handed.set(name, covers.get(value)); return covers.get(value); }
    const told = function (...args) { say('↩ ' + name + '(' + args.map(one => plain(one)).join(', ') + ')'); return give(value.apply(this, args.map((one, i) => cover(one, `${name}#${i}`))), name + '=>'); };
    covers.set(value, told);
    handed.set(name, told);
    return told;
  }
  if (deep > 1) return value;
  if (Array.isArray(value)) return value.some(one => reals.has(one) || typeof one === 'function') ? value.map((one, i) => give(one, `${name}[${i}]`, deep + 1)) : value;
  if (!literal(value)) return value;
  // 조립이 막 만든 물체다. 받는 쪽이 고쳐 쓰므로 새로 만들지 않고 막만 벗긴다.
  for (const [key, own] of Object.entries(Object.getOwnPropertyDescriptors(value))) if ('value' in own && own.writable) { const next = give(own.value, name + '.' + key, deep + 1); if (next !== own.value) value[key] = next; }
  return value;
}

/** 조립이 받는 값에 막을 씌운다. three 의 물체와 배열은 그대로 준다. */
export function cover(value, name) {
  if (value === null || typeof value !== 'object' && typeof value !== 'function' || reals.has(value)) return value;
  if (covers.has(value)) return covers.get(value);
  if (value instanceof Promise) return value.then(done => cover(done, name));
  if (typeof value === 'object' && (three(value) || Array.isArray(value) || ArrayBuffer.isView(value) || value instanceof Map || value instanceof Set || value instanceof WeakMap || value instanceof AbortSignal || value.isLayers || value.isCamera)) return value;
  if (typeof value === 'function' && /^class\b/.test(Function.prototype.toString.call(value))) return value;
  names.set(value, name);
  const own = target => names.get(target);
  const made = new Proxy(value, {
    apply(target, self, args) {
      const sent = args.map((one, i) => give(one, `${own(target)}#${i}`));
      say(own(target) + '(' + sent.map(one => plain(one)).join(', ') + ')');
      return cover(Reflect.apply(target, raw(self), sent), own(target) + '()');
    },
    get(target, key) {
      const got = Reflect.get(target, key, target), fixed = Object.getOwnPropertyDescriptor(target, key);
      if (typeof key === 'symbol' || got === null || typeof got !== 'object' && typeof got !== 'function' || key === 'prototype' || fixed && !fixed.configurable && !fixed.writable) return got;
      // 메서드는 제 물체의 것으로 불러야 한다.
      if (typeof got === 'function' && ['call', 'apply', 'bind'].includes(key)) return got;
      return cover(got, own(target) + '.' + key);
    },
    set(target, key, next) {
      const sent = give(next, own(target) + '.' + String(key));
      say(own(target) + '.' + String(key) + ' = ' + plain(sent));
      return Reflect.set(target, key, sent, target);
    },
    deleteProperty(target, key) { say('지움 ' + own(target) + '.' + String(key)); return Reflect.deleteProperty(target, key); },
  });
  covers.set(value, made); reals.set(made, value);
  return made;
}

/** 모듈이 내보내는 이름. `moving` 은 나중에 바뀌는 `let` 이라 막을 씌우지 않고 이어 준다. */
function exportsOf(url) {
  const names = new Set(), moving = new Set(), lets = new Set();
  const bound = (name, note) => { if (ts.isIdentifier(name)) note(name.text); else for (const one of name.elements) if (one.name) bound(one.name, note); };
  for (const node of ts.createSourceFile(url, readFileSync(new URL(url), 'utf8'), ts.ScriptTarget.Latest).statements) {
    const out = node.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword);
    if (ts.isVariableStatement(node)) for (const { name } of node.declarationList.declarations) bound(name, text => { if (!(node.declarationList.flags & ts.NodeFlags.Const)) lets.add(text); if (out) names.add(text); });
    else if (out) names.add(node.modifiers.some(({ kind }) => kind === ts.SyntaxKind.DefaultKeyword) ? 'default' : node.name.text);
    else if (ts.isExportAssignment(node)) names.add('default');
    else if (ts.isExportDeclaration(node)) {
      if (node.exportClause) for (const { name, propertyName } of node.exportClause.elements) { names.add(name.text); if (lets.has((propertyName ?? name).text)) moving.add(name.text); }
      else { const more = exportsOf(new URL(node.moduleSpecifier.text, url).href); for (const name of more.names) if (name !== 'default') names.add(name); for (const name of more.moving) moving.add(name); }
    }
  }
  for (const name of lets) if (names.has(name)) moving.add(name);
  return { names: [...names], moving };
}
globalThis.battleOrder = { cover };
registerHooks({
  resolve(id, context, next) {
    const found = next(id, context);
    return assembly.test(context.parentURL ?? '') && /\/game-(?:mode|map)\/src\/.*\.js$/.test(found.url) && !assembly.test(found.url) && !/\/(?:battle|render)\/three\.js$/.test(found.url) ? { ...found, url: found.url + '?told', shortCircuit: true } : found;
  },
  load(url, context, next) {
    if (!url.endsWith('?told')) return next(url, context);
    const real = url.slice(0, -5), { names: all, moving } = exportsOf(real), short = real.replace(/.*\/game-map\/src\//, '').replace(/.*\/game-mode\/src\//, '원본/').replace(/\.js$/, '');
    return { shortCircuit: true, format: 'module', source: `import * as real from ${JSON.stringify(real)};\n` + all.map((name, i) => moving.has(name) ? `export { ${name} } from ${JSON.stringify(real)};`
      : `const own${i} = globalThis.battleOrder.cover(real[${JSON.stringify(name)}], ${JSON.stringify(short + ' ' + name)}); export { own${i} as ${name} };`).join('\n') };
  },
});
