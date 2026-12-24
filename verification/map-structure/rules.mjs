// 정본: [지도·게임 코드의 층](../../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)
import { allowed, door, layerOf, modeNames, modeOf, modes } from './layers.mjs';

export const LIMIT = 250;
const short = file => file.replace('game-map/src/', 'map/').replace('game-mode/src/', 'mode/');

/** 서로 부르는 파일 묶음. 동적 import 도 센다. */
export function cycles(graph) {
  const index = new Map(), low = new Map(), open = [], out = [];
  let next = 0;
  function visit(file) {
    index.set(file, next); low.set(file, next++); open.push(file);
    for (const { to } of graph.get(file).imports) {
      if (!index.has(to)) { visit(to); low.set(file, Math.min(low.get(file), low.get(to))); }
      else if (open.includes(to)) low.set(file, Math.min(low.get(file), index.get(to)));
    }
    if (low.get(file) !== index.get(file)) return;
    const group = open.splice(open.indexOf(file));
    if (group.length > 1 || graph.get(file).imports.some(({ to }) => to === file)) out.push(group.sort().join(' <> '));
  }
  for (const file of graph.keys()) if (!index.has(file)) visit(file);
  return out.sort();
}

/** 층을 거스르는 import. 같은 두 파일은 한 번만 센다. */
export function backward(graph, layer = layerOf) {
  const out = new Map();
  for (const [file, { imports }] of graph) for (const { to, line, guarded } of imports) {
    if (guarded && file === door.from && to === door.to) continue;
    if (!allowed[layer(file)]?.includes(layer(to))) out.set(file + ' > ' + to, `${file}:${line} ${layer(file)} 층이 ${layer(to)} 층 ${short(to)} 을 부릅니다.`);
  }
  return out;
}

/** 공용 지도가 모드를 부르거나 두 모드가 서로 부르는 import. */
export function crossed(graph, mode = modeOf) {
  const out = new Map();
  for (const [file, { imports }] of graph) for (const { to, line } of imports) {
    if (!modes[mode(file)].includes(mode(to))) out.set(file + ' > ' + to, `${file}:${line} ${modeNames[mode(file)]}가 ${modeNames[mode(to)]}의 ${short(to)} 을 부릅니다.`);
  }
  return out;
}

/** 상한보다 긴 함수. 같은 이름이 한 파일에 둘이면 긴 쪽을 센다. */
export function longFunctions(graph) {
  const out = new Map();
  for (const [file, { functions }] of graph) for (const { path, lines, line } of functions) {
    const key = file + ' # ' + path;
    if (lines > LIMIT && !(out.get(key)?.lines >= lines)) out.set(key, { lines, line, file });
  }
  return out;
}

/** 지금 상태(`graph`)를 적어 둔 상태(`known`)와 견준다. `base` 는 develop 에 있는 상한이다. */
export function judge(graph, known, base) {
  const errors = [], shorter = [];
  for (const [file, { unknown }] of graph) for (const { to, line } of unknown) errors.push(`${file}:${line} 찾을 수 없는 import ${to}`);
  const against = backward(graph), rings = cycles(graph), long = longFunctions(graph);
  for (const [pair, message] of against) if (!known.backward.includes(pair)) errors.push('거꾸로 가는 의존: ' + message);
  for (const pair of known.backward) if (!against.has(pair)) errors.push('사라진 의존이 목록에 남았습니다. 지우세요: ' + pair);
  const across = crossed(graph);
  for (const [pair, message] of across) if (!known.modes.includes(pair)) errors.push('모드를 넘는 의존: ' + message);
  for (const pair of known.modes) if (!across.has(pair)) errors.push('사라진 모드 의존이 목록에 남았습니다. 지우세요: ' + pair);
  for (const pair of known.modes) if (base?.modes && !base.modes.includes(pair)) errors.push('모드 의존 목록은 줄이기만 합니다: ' + pair);
  for (const ring of rings) if (!known.cycles.includes(ring)) errors.push('순환 의존: ' + ring);
  for (const ring of known.cycles) if (!rings.includes(ring)) errors.push('사라진 순환이 목록에 남았습니다. 지우세요: ' + ring);
  for (const [key, { lines, line, file }] of long) {
    const most = known.functions[key];
    if (most === undefined) errors.push(`${file}:${line} 함수가 ${lines}줄입니다. ${LIMIT}줄까지 씁니다: ${key}`);
    else if (lines > most) errors.push(`${file}:${line} 함수가 ${lines}줄로 길어졌습니다. 상한은 ${most}줄입니다: ${key}`);
    else if (lines < most) shorter.push(key);
  }
  for (const key of Object.keys(known.functions)) if (!long.has(key)) shorter.push(key);
  if (base) for (const [key, most] of Object.entries(known.functions)) {
    if (!(base.functions[key] >= most)) errors.push(`상한은 줄이기만 합니다. develop 은 ${base.functions[key] ?? '없음'}, 지금은 ${most}: ${key}`);
  }
  return { errors, shorter };
}
