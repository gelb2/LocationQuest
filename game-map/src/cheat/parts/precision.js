// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 화소 셰이더 글의 기본 정밀도를 mediump 로 낮추고, 16비트에서 깨지는 값만 highp 로 적는다. 글만 다루고 WebGL 은 부르지 않는다.
// 지키는 값: 위치·거리·그림 좌표·깊이·그림자·해시, 그리고 꼭짓점 셰이더와 함께 쓰는 유니폼(정밀도가 다르면 연결이 실패한다). 이 값에서 셈한 지역 변수와 함수의 인자도 따라가며 지킨다.
// 정수의 기본 정밀도와 그림자 샘플러는 건드리지 않는다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:precision');

const number = 'float|vec[234]|mat[234](?:x[234])?', sampler = 'sampler2D|samplerCube|sampler3D|sampler2DArray', level = '(?:highp|mediump|lowp)';
/** 값이 0과 몇 사이에 머무는 이름. 색, 법선, 세기, 섞는 비율이다. `far` 에 걸리면 이 목록을 보지 않는다. */
const near = /colou?r|normal|tint|tone|diffuse|emissive|specular|sheen|clearcoat|iridescence|rough|metal|opacity|alpha|fade|glow|shade|light|probe|leaf|grain|season|dusk|mask|mix|intensity|exposure|reflectivity/i;
const far = /pos|coord|world|uv|depth|dist|eye|view|matrix|place|height|point|size|time|clock|second|noise|area|aim|[a-z]At$|^at$/i;
/** 묶음의 멤버와 구조체의 칸 가운데 자리와 거리. */
const spot = /^(?:\w*[pP]osition|\w*[cC]oord|distance|\w*[mM]atrix|\w*[dD]epth|\w*[wW]orld\w*)$/;
const deep = /depth|height|shadow|noise|control|position|world|area|pose|data|ltc/i;
/** 통째로 highp 로 둘 함수. 해시와 난수, 그림자와 깊이, 아주 작은 수로 나누는 반사 식이다. */
const frailName = /hash|noise|rand|dither|shadow|depth|pack|viewz|perspective|ggx|charlie|ltc|cubeuv/i, frailBody = /fract\s*\(\s*sin|EPSILON|\d[eE]-\d|(?<![\w.])\d{4,}|(?<![\w.])\d{3}\.\d*[1-9]/;
const large = /depth|viewz|world|position|height|perspective|unpack|cubeuv/i, big = /(?<![\w.])\d{4,}|(?<![\w.])\d{3}\.\d*[1-9]/;
/** 인자가 커도 답은 작은 함수. */
const small = new Set(['normalize', 'smoothstep', 'step', 'sin', 'cos', 'fract', 'sign', 'saturate', 'atan', 'asin', 'acos', 'tanh']);
const reads = /^texture|^texel|^sample/;

const none = new Set();

/** `#if` 의 조건을 셈한다. 적지 않은 이름은 0 이다. 모르는 글자가 있으면 멈춘다. */
function truth(text, macros) {
  const tokens = text.match(/defined|\w+|&&|\|\||[=!<>]=|[-+*/%<>!()]/g) ?? [], sides = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
  let i = 0;
  const work = { '||': (a, b) => +(!!a || !!b), '&&': (a, b) => +(!!a && !!b), '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b), '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => Math.trunc(a / b), '%': (a, b) => a % b };
  function value(name, depth = 0) { if (/^\d+$/.test(name)) return Number(name); const body = macros.get(name); return body === undefined || body === '' || depth > 8 ? 0 : /^\w+$/.test(body) ? value(body, depth + 1) : truth(body, macros); }
  function one() {
    const token = tokens[i++];
    if (token === '!') return +!one();
    if (token === '-') return -one();
    if (token === '(') { const inner = level(0); if (tokens[i++] !== ')') throw new Error('조건의 괄호'); return inner; }
    if (token === 'defined') { const round = tokens[i] === '('; if (round) i++; const name = tokens[i++]; if (round) i++; return +macros.has(name); }
    if (token === undefined || !/^\w+$/.test(token)) throw new Error('조건을 풀지 못함 ' + text);
    return value(token);
  }
  function level(rank) { if (rank === sides.length) return one(); let left = level(rank + 1); while (sides[rank].includes(tokens[i])) { const sign = tokens[i++]; left = work[sign](left, level(rank + 1)); } return left; }
  return level(0);
}
/** 브라우저가 실제로 엮는 줄만 남긴 글. 주석, 전처리 줄, 조건에서 빠진 줄은 같은 길이의 빈칸이라 자리가 원래 글과 같다. */
export function bare(text) {
  const blank = part => part.replace(/[^\n]/g, ' '), macros = new Map([['GL_ES', '1'], ['__VERSION__', '300']]), stack = [];
  const on = () => stack.every(({ live }) => live);
  const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, blank).replace(/^(?:[ \t]*#(?:[^\n\\]|\\[\s\S])*|.*)$/gm, line => {
    const [, word, rest = ''] = line.match(/^\s*#\s*(\w+)\s*([\s\S]*)$/) ?? [], top = stack.at(-1), given = rest.trim();
    if (!word) return on() ? line : blank(line);
    if (/^if/.test(word)) { const live = on() && Boolean(word === 'if' ? truth(given, macros) : macros.has(given.match(/^\w+/)?.[0]) === (word === 'ifdef')); stack.push({ live, met: live }); }
    else if (word === 'elif') { top.live = false; top.live = !top.met && on() && Boolean(truth(given, macros)); top.met ||= top.live; }
    else if (word === 'else') { top.live = !top.met; top.met = true; }
    else if (word === 'endif') stack.pop();
    else if (word === 'define' && on()) { const [, name, args, body] = given.match(/^(\w+)(\([^)]*\))?\s*([\s\S]*)$/); macros.set(name, args ? '' : body.trim()); }
    else if (word === 'undef' && on()) macros.delete(given);
    return blank(line);
  });
  return { code, macros };
}
/** 여는 괄호 `at` 의 짝. 없으면 -1. */
function closing(code, at) {
  for (let i = at, depth = 0; i < code.length; i++) if ('([{'.includes(code[i])) depth++; else if (')]}'.includes(code[i]) && !--depth) return i;
  return -1;
}
/** 괄호 밖의 쉼표로 나눈다. */
function split(text) {
  const out = [];
  let from = 0, depth = 0;
  for (let i = 0; i <= text.length; i++) {
    if (i === text.length || text[i] === ',' && !depth) { out.push(text.slice(from, i)); from = i + 1; }
    else if ('([{'.includes(text[i])) depth++; else if (')]}'.includes(text[i])) depth--;
  }
  return out;
}
/** 바깥에 적은 선언과 함수. 괄호의 짝이 맞지 않으면 undefined. */
function pieces(code) {
  const out = [];
  for (let i = 0, from = -1; i < code.length; i++) {
    if (from < 0) { if (/[\s;]/.test(code[i])) continue; from = i; }
    if (code[i] === '}' || code[i] === ')') return;
    if (code[i] === ';') { out.push({ from, to: i, code: code.slice(from, i) }); from = -1; continue; }
    if (code[i] !== '{' && code[i] !== '(') continue;
    const end = closing(code, i);
    if (end < 0) return;
    if (code[i] === '{') {
      const head = code.slice(from, i), made = head.match(new RegExp(`^(${level}\\s+)?(\\w+)\\s+(\\w+)\\s*\\(([\\s\\S]*)\\)\\s*$`));
      if (made) { out.push({ from, to: end + 1, name: made[3], type: made[2], said: made[1], open: i, head: from + head.indexOf('('), args: made[4], code: code.slice(from, end + 1) }); from = -1; }
    }
    i = end;
  }
  return out;
}
const declared = new RegExp(`\\b(?:(${level})\\s+)?(${number})\\s+(?=[A-Za-z_]\\w*\\s*(?:[=;,\\[]|$))`, 'g');
/** 숫자 형식의 선언들. `at` 은 형식의 자리, `names` 는 [이름, 처음 값] 이다. */
export function declarations(code, offset = 0) {
  return [...code.matchAll(declared)].map(found => {
    const start = found.index + found[0].length;
    let end = start;
    while (end < code.length && code[end] !== ';') { if ('([{'.includes(code[end])) { const to = closing(code, end); if (to < 0) break; end = to; } else if (')]}'.includes(code[end])) break; end++; }
    const names = split(code.slice(start, end)).map(each => each.match(/^\s*(\w+)\s*(?:\[[^\]]*\]\s*)*(?:=([\s\S]*))?$/)).filter(Boolean).map(([, name, value = '']) => [name, value]);
    return { at: offset + found.index + found[0].indexOf(found[2]), said: found[1], names };
  });
}
/** 이름 뒤의 괄호를 모두 찾는다: [이름, 여는 자리, 닫는 자리]. */
export function calls(code) {
  const out = [];
  for (const found of code.matchAll(/(?<![\w.])([A-Za-z_]\w*)\s*\(/g)) { const open = found.index + found[0].length - 1, end = closing(code, open); if (end > 0) out.push([found[1], open, end]); }
  return out;
}

/** 꼭짓점 셰이더도 받는 유니폼과 묶음, 구조체의 이름. */
function sharedWith(vertex) {
  const names = new Set();
  for (const { code } of pieces(bare(vertex).code) ?? []) {
    if (!/\buniform\b/.test(code)) continue;
    const block = code.match(/\buniform\s+(\w+)\s*\{/);
    if (block) { names.add(block[1]); continue; }
    const [, type, list] = code.match(new RegExp(`\\buniform\\s+(?:${level}\\s+)?(\\w+)\\s+([\\s\\S]*)$`)) ?? [];
    if (type) { names.add(type); for (const each of split(list)) names.add(each.trim().match(/^\w+/)?.[0]); }
  }
  return names;
}

/** 낮춘 글. `vertex` 는 짝이 되는 꼭짓점 셰이더다. 글의 짜임을 풀지 못하면 undefined 이고, 부른 쪽은 원래 셰이더를 그대로 쓴다. */
export function lowered(fragment, vertex) {
  let read, shared;
  try { read = bare(fragment); shared = sharedWith(vertex); } catch { return; }
  const { code, macros } = read, parts = pieces(code);
  if (!parts || !/\bprecision\s+highp\s+float\b/.test(code)) return;
  const edits = [], wide = new Set(), pins = new Set(), functions = new Map(), loose = [];
  const pin = at => { if (pins.has(at)) return false; pins.add(at); return true; };
  /** 이름 하나하나를 보고 선언을 통째로 지킨다. */
  const keep = ({ at, said, names }, test) => { if (said ? said === 'highp' : names.some(([name]) => test(name))) { if (!said) pin(at); for (const [name] of names) wide.add(name); return true; } return false; };

  for (const part of parts) {
    const { from, code: own, name } = part;
    if (/^precision\b/.test(own)) { const found = own.match(new RegExp(`^precision\\s+(highp)\\s+(?:float|${sampler})$`)); if (found) edits.push({ at: from + own.indexOf('highp'), cut: 5, text: 'mediump' }); continue; }
    if (name) {
      const frail = name !== 'main' && (frailName.test(name) || frailBody.test(own)), params = part.args.trim() && part.args.trim() !== 'void' ? split(part.args) : [];
      let at = part.head + 1;
      const made = { ...part, frail, wide: new Set() };
      made.params = params.map(text => { const type = text.match(new RegExp(`\\b(${level}\\s+)?(${number})\\s+(\\w+)`)), found = { name: text.match(/(\w+)\s*(?:\[[^\]]*\]\s*)?$/)?.[1], out: /\b(?:in)?out\b/.test(text), only: /\bout\b/.test(text), at: type && !type[1] ? at + type.index : undefined }; at += text.length + 1; if (/\bhighp\b/.test(text)) made.wide.add(found.name); return found; });
      if (!functions.has(name)) functions.set(name, []);
      functions.get(name).push(made);
      if (frail && large.test(name)) wide.add(name);
      continue;
    }
    if (/^(?:layout\s*\([^)]*\)\s*)?uniform\b[^;]*\{|^struct\b/.test(own)) {
      const block = /\buniform\b/.test(own.slice(0, own.indexOf('{'))), all = block || shared.has(own.match(/^struct\s+(\w+)/)?.[1]), open = own.indexOf('{') + 1;
      for (const each of declarations(own.slice(open, own.lastIndexOf('}')), from + open)) {
        const held = each.said ? each.said === 'highp' : all || each.names.some(([key]) => spot.test(key));
        if (held && !each.said) pin(each.at);
        if (held && block) for (const [key] of each.names) wide.add(key);
      }
      continue;
    }
    const picture = own.match(new RegExp(`\\buniform\\s+(${level}\\s+)?(${sampler})\\s+([\\s\\S]*)$`));
    if (picture) {
      const names = split(picture[3]).map(each => each.trim().match(/^\w+/)?.[0]);
      if (picture[1] ? /highp/.test(picture[1]) : names.some(each => shared.has(each) || deep.test(each))) { if (!picture[1]) pin(from + own.search(new RegExp(`\\b${picture[2]}\\b`))); for (const each of names) wide.add(each); }
      continue;
    }
    // 내보내는 색은 형식만 highp 이고 담긴 값은 색이다.
    if (/^(?:layout\s*\([^)]*\)\s*)?out\b/.test(own)) continue;
    const carried = /^(?:layout\s*\([^)]*\)\s*)?(?:(?:flat|smooth|centroid)\s+)*(?:varying|in|uniform)\b/.test(own);
    for (const each of declarations(own, from)) if (carried) keep(each, key => shared.has(key) || far.test(key) || !near.test(key)); else if (!keep(each, () => big.test(own) || frailBody.test(own))) loose.push(each);
  }

  /** 큰 값이 남는 식인가. 답이 작은 함수의 인자는 보지 않는다. */
  function reaches(text, own) {
    let left = text;
    for (const [name, open, end] of calls(text)) {
      const inner = left.slice(open + 1, end), bounded = small.has(name) || functions.has(name) || name === 'clamp' && /,\s*0?\.0*\s*,\s*1\.0*\s*$/.test(inner) || reads.test(name) && !wide.has(inner.match(/\w+/)?.[0]);
      if (bounded) left = left.slice(0, open + 1) + ' '.repeat(end - open - 1) + left.slice(end);
    }
    for (const [, dot, name] of left.matchAll(/(\.\s*)?(?<!\w)([A-Za-z_]\w*)/g)) if (dot ? spot.test(name) : own.has(name) || wide.has(name)) return true;
    return false;
  }
  const flat = [...functions.values()].flat(), open = flat.filter(({ frail }) => !frail);
  for (const each of open) {
    each.body = each.code.slice(each.open - each.from); each.locals = declarations(each.body, each.open);
    each.known = new Set([...each.locals.flatMap(({ names }) => names.map(([name]) => name)), ...each.params.filter(({ at }) => at !== undefined).map(({ name }) => name)]);
    each.sets = [...each.body.matchAll(/(?<![\w.])([A-Za-z_]\w*)(?:\s*\.\s*\w+|\s*\[[^\]]*\])*\s*[-+*/]?=(?!=)\s*([^;]*)/g)].map(([, name, value]) => [name, value]);
    each.returns = [...each.body.matchAll(/\breturn\b([^;]*);/g)].map(([, value]) => value); each.calls = calls(each.body).filter(([name]) => functions.has(name)).map(([name, from, to]) => [name, split(each.body.slice(from + 1, to))]);
    for (const { names, said } of each.locals) if (said === 'highp') for (const [name] of names) each.wide.add(name);
  }
  // 지킬 값에서 셈한 것도 지킨다. 더 늘지 않을 때까지 되풀이한다.
  const free = new Set(loose.flatMap(({ names }) => names.map(([name]) => name)));
  for (let grown = true; grown;) {
    grown = false;
    const hold = (each, name) => { const own = each.known.has(name) ? each.wide : free.has(name) ? wide : undefined; if (own && !own.has(name)) { own.add(name); grown = true; } };
    for (const [name, body] of macros) if (body && !wide.has(name) && reaches(body, none)) { wide.add(name); grown = true; }
    for (const each of open) {
      const heavy = text => { if (big.test(text)) for (const [name] of text.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)) hold(each, name); };
      for (const { names, said } of each.locals) if (!said) for (const [name, value] of names) { heavy(value); if (reaches(value, each.wide)) for (const [other] of names) hold(each, other); }
      for (const [name, value] of each.sets) { heavy(value); if (reaches(value, each.wide)) hold(each, name); }
      if (!wide.has(each.name) && each.returns.some(value => reaches(value, each.wide))) { wide.add(each.name); grown = true; }
      for (const [name, args] of each.calls) for (const { params, frail, wide: inside } of functions.get(name)) params.forEach((param, i) => {
        // 전처리로 인자의 수가 갈리는 함수는 어느 인자인지 알 수 없어 모두 지킨다.
        if (params.length !== args.length) { if (functions.get(name).length === 1 && param.at !== undefined && !inside.has(param.name)) { inside.add(param.name); grown = true; } return; }
        if (!param.only && !frail && param.at !== undefined && !inside.has(param.name) && reaches(args[i], each.wide)) { inside.add(param.name); grown = true; }
        if (param.out && (frail ? large.test(name) || far.test(param.name) : inside.has(param.name))) hold(each, args[i].match(/\w+/)?.[0]);
      });
    }
  }

  for (const each of loose) if (each.names.some(([name]) => wide.has(name)) && !each.said) pin(each.at);
  for (const { frail, from, to, said, type, name, locals, params, wide: own } of flat) {
    const typed = new RegExp(`^(?:${number})$`).test(type) && !said;
    if (frail) {
      edits.push({ at: from, cut: 0, text: 'precision highp float; precision highp sampler2D; ' + (typed && !wide.has(name) ? 'mediump ' : '') }, { at: to, cut: 0, text: ' precision mediump float; precision mediump sampler2D;' });
      continue;
    }
    if (typed && wide.has(name)) pin(from);
    for (const each of locals) if (!each.said && each.names.some(([key]) => own.has(key))) pin(each.at);
    for (const { name: key, at } of params) if (at !== undefined && own.has(key)) pin(at);
  }
  for (const at of pins) edits.push({ at, cut: 0, text: 'highp ' });
  let text = fragment;
  // 뒤에서부터 고친다. 같은 자리면 나중에 적은 것이 뒤에 온다.
  for (const { at, cut, text: put } of edits.reverse().sort((a, b) => b.at - a.at)) text = text.slice(0, at) + put + text.slice(at + cut);
  return text;
}
