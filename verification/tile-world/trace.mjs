// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 대역이 받은 값과 돌려준 값을 이름으로 적는다. 함수를 받으면 정해 둔 자리로 불러 보고 답과 그 안에서 부른 것을 함께 적는다.
import * as THREE from 'three';

let write, rich = {}, probing, asking = false;
const names = new WeakMap(), counts = new Map();
const holds = value => value !== null && (typeof value === 'object' || typeof value === 'function');
const plain = value => holds(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));

/** 이제부터 적는다. `more[이름]` 은 적는 동안만 쓰는 대역이다. */
export function startTrace(say, more) { write = say; rich = more; asking = false; counts.clear(); }
/** 이제부터 받은 함수를 불러 본다. 지도를 여는 동안에는 부르면 상태가 바뀌는 함수를 건넨다. */
export function askFunctions() { asking = true; }
export function stopTrace() { write = undefined; rich = {}; }
/** 대역이 스스로 본 것을 적는다. */
export function tell(...words) { write?.('·', ...words); }
/** `work` 를 하는 동안에는 적지 않는다. */
export function quiet(work) { const kept = write; write = undefined; try { return work(); } finally { write = kept; } }
/** 값과 그 안의 값에 이름을 붙인다. */
export function name(value, label, depth = 3) {
  if (!holds(value) || names.has(value)) return value;
  names.set(value, label);
  if (depth && (plain(value) || Array.isArray(value))) for (const key of Object.keys(value)) name(value[key], label + '.' + key, depth - 1);
  return value;
}

/** 자리로도 물체로도 숫자로도 읽히는 값. 조각 안의 두 자리와 조각 밖의 한 자리다. */
const spots = [[3, 4, '가'], [200, -150, '나'], [500, 40, '다']].map(([x, z, id]) => Object.assign([x, z], { x, z, y: 1, id, height: 5, spread: 2, point: [x, z], role: 'signal', distanceTo: () => 7, zoom: 3, [Symbol.toPrimitive]: () => x }));
function ask(work) {
  const answers = spots.map((spot, i) => {
    const calls = probing = [];
    try { const answer = work(spot, spot.z, i); return (calls.length ? calls.join('+') + ':' : '') + say(answer, 1); } catch (error) { return '오류 ' + error.message; }
  });
  probing = undefined;
  return 'ƒ' + work.length + '{' + (new Set(answers).size === 1 ? answers[0] : answers.join(' | ')) + '}';
}
function say(value, depth = 3) {
  if (typeof value === 'number') return String(Math.round(value * 1e4) / 1e4);
  if (!holds(value)) return typeof value === 'string' ? `'${value}'` : String(value);
  if (names.has(value)) return '<' + names.get(value) + '>';
  if (typeof value === 'object' && value.slot && value.loose) return `<조각 ${value.state} 할 일 ${value.tasks.length} 빛 ${value.light.length} 때마다 ${value.tick.length} 시야 ${value.clear.length} 떠날 때 ${value.lifetime.length} 주인공 ${value.subjects.length}>`;
  if (typeof value === 'function') return probing || !asking ? 'ƒ' : ask(value);
  if (value.isObject3D) return `${value.type}(${value.name}${value.children.length ? ': ' + value.children.map(each => each.name || each.type).join(' ') : ''})`;
  if (value.isMaterial || value.isTexture || value.isBufferGeometry) return value.type + ' ' + value.name;
  if (value.isVector3 || value.isVector2) return `(${value.toArray().map(each => say(each)).join(' ')})`;
  if (value.isBox3) return `상자${say(value.min)}${say(value.max)}`;
  if (value instanceof Set) return `모음{${[...value].map(each => say(each, depth - 1)).join(' ')}}`;
  if (value instanceof Map) return `표{${[...value].map(([key, each]) => say(key) + '=' + say(each, depth - 1)).join(' ')}}`;
  if (ArrayBuffer.isView(value)) return value.constructor.name + value.length;
  if (!depth) return Array.isArray(value) ? `[${value.length}]` : '{…}';
  if (Array.isArray(value)) return `[${value.map(each => say(each, depth - 1)).join(', ')}]`;
  if (!plain(value)) return value.constructor?.name ?? '물체';
  return `{${Object.keys(value).map(key => key + ': ' + say(value[key], depth - 1)).join(', ')}}`;
}
export const describe = value => say(value);

/** 돌려준 값. 함수는 부를 때마다 적고, 물체는 그 안의 함수까지 적는다. */
function given(value, label) {
  if (!holds(value) || names.has(value)) return value;
  if (typeof value === 'function') return name(new Proxy(value, { apply: (work, self, args) => call(label, work, self, args) }), label);
  if (typeof value.then === 'function') return value.then(found => given(found, label));
  if (typeof value.next === 'function') return (function* () { return given(yield* value, label); })();
  if (Array.isArray(value) || plain(value)) {
    names.set(value, label);
    for (const key of Object.keys(value)) if (holds(value[key])) value[key] = given(value[key], label + '.' + key);
    return value;
  }
  return name(value, label);
}
function call(label, work, self, args) {
  if (!write) return work.apply(self, args);
  if (probing) { probing.push(label); return work.apply(self, args); }
  const asked = asking;
  asking &&= !changing.test(label);
  write('·', label + '(' + args.map(each => say(each)).join(', ') + ')');
  asking = asked;
  const turn = (counts.get(label) ?? 0) + 1;
  counts.set(label, turn);
  return given(work.apply(self, args), label + '#' + turn);
}
/** 적는 동안에는 `more` 의 대역을 쓰고 부른 일을 적는다. 적지 않을 때는 `value` 와 같다. */
export function watched(label, value) {
  if (typeof value !== 'function') return value;
  return new Proxy(value, {
    apply(_, self, args) { const work = write && rich[label] || value; return write && !silent.has(label) ? call(label, work, self, args) : work.apply(self, args); },
    construct(_, args) { return write ? given(Reflect.construct(rich[label] ?? value, args), label) : Reflect.construct(value, args); },
  });
}
// 건넨 함수를 부르면 지도의 상태가 바뀌는 것.
const changing = /^(sheetUploader|spanSender|surfaceUploader|tileResources|drawTilePlan)/;
// 묶음마다 부르는 뒷일은 묶음이 붙는 차례로 이미 적힌다.
const silent = new Set(['packGroupSteps', 'boundSteps', 'limitReach', 'collectionWatch', 'indoors', 'touch']);
/** 이름이 붙은 작은 형상. */
export function shape(label) { const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshStandardMaterial()); mesh.name = label; mesh.material.userData.dusk = { value: 0 }; return mesh; }
