// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 셰이더 글을 자바스크립트 함수로 옮겨 Node에서 돌린다. 그래픽 장치도 브라우저도 쓰지 않는다. 게임의 이펙트 셰이더가 쓰는 문법만 안다.
// 형이 맞지 않는 식(int와 float를 섞거나 길이가 다른 벡터를 더하는 것)은 기기의 컴파일러처럼 에러로 멈춘다.

const kinds = new Set(['void', 'bool', 'int', 'float', 'vec2', 'vec3', 'vec4', 'ivec2', 'ivec3', 'ivec4', 'bvec2', 'bvec3', 'bvec4', 'mat2', 'mat3', 'mat4', 'sampler2D']);
const words = /\s*(?:(\d+\.\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?|\d+[eE][-+]?\d+)|(\d+)|([A-Za-z_]\w*)|(\+\+|--|&&|\|\||[-+*/<>=!]=|[-+*/<>=!?:;,.(){}[\]]))/y;
const size = type => /vec/.test(type) ? Number(type.at(-1)) : 1, many = type => /vec/.test(type), square = type => type.startsWith('mat') ? Number(type.at(-1)) : 0;
const vec = (n, base = 'float') => n === 1 ? base : (base === 'int' ? 'ivec' : base === 'bool' ? 'bvec' : 'vec') + n, baseOf = type => type.startsWith('ivec') ? 'int' : type.startsWith('bvec') ? 'bool' : many(type) || square(type) ? 'float' : type;

function tokensOf(text) {
  const plain = text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '').replace(/^\s*#[^\n]*$/gm, ''), out = [];
  words.lastIndex = 0;
  while (/\S/.test(plain.slice(words.lastIndex))) {
    const from = words.lastIndex, found = words.exec(plain);
    if (!found) throw new SyntaxError('읽지 못한 글자: ' + plain.slice(from, from + 40));
    const [, real, whole, name, sign] = found;
    out.push(real ? { kind: 'float', text: real } : whole ? { kind: 'int', text: whole } : name ? { kind: 'name', text: name } : { kind: 'sign', text: sign });
  }
  return out;
}

/** 내장 함수의 결과의 형. 인자의 형이 맞지 않으면 아무것도 주지 않는다. */
const same = types => types.every(type => type === types[0] && baseOf(type) === 'float') ? types[0] : undefined;
const loose = types => baseOf(types[0]) !== 'float' ? undefined : types.slice(1).every(type => type === types[0] || type === 'float') ? types[0] : undefined;
const builtins = {
  ...Object.fromEntries('sin cos tan exp log log2 sqrt abs floor fract normalize sign ceil'.split(' ').map(name => [name, types => types.length === 1 ? same(types) : undefined])),
  ...Object.fromEntries('pow atan reflect'.split(' ').map(name => [name, same])),
  ...Object.fromEntries('min max mod'.split(' ').map(name => [name, types => types.length === 2 ? loose(types) ?? (types[0] === 'int' && types[1] === 'int' && name !== 'mod' ? 'int' : types[0] === types[1] && types[0].startsWith('ivec') ? types[0] : undefined) : undefined])),
  clamp: types => types.length === 3 && types[1] === types[2] ? loose(types) ?? (types.every(type => type === 'int') ? 'int' : undefined) : undefined,
  mix: types => types.length === 3 && types[0] === types[1] ? loose(types) : undefined,
  step: ([edge, value]) => edge === value || edge === 'float' ? value : undefined,
  smoothstep: ([low, high, value]) => low === high && (low === value || low === 'float') ? value : undefined,
  length: ([type]) => many(type) || type === 'float' ? 'float' : undefined, dot: ([a, b]) => a === b ? 'float' : undefined,
  cross: ([a, b]) => a === 'vec3' && b === 'vec3' ? 'vec3' : undefined, distance: ([a, b]) => a === b ? 'float' : undefined,
  any: ([type]) => type.startsWith('bvec') ? 'bool' : undefined, all: ([type]) => type.startsWith('bvec') ? 'bool' : undefined,
  ...Object.fromEntries(['lessThan', 'greaterThan'].map(name => [name, ([a, b]) => a === b && many(a) ? 'bvec' + size(a) : undefined])),
  texture2D: types => types[0] === 'sampler2D' && types[1] === 'vec2' && (types.length === 2 || types[2] === 'float' && types.length === 3) ? 'vec4' : undefined,
  texelFetch: ([map, at, level]) => map === 'sampler2D' && at === 'ivec2' && level === 'int' ? 'vec4' : undefined,
};

/** 글 하나를 옮긴다. `{ names, run }` 에서 `names` 는 uniform, attribute, varying 의 형이고 `run(값, 읽기)` 는 main 을 한 번 돌려 버렸는지를 준다. */
export function compile(text, given = {}) {
  const tokens = tokensOf(text), names = { uniform: {}, attribute: {}, varying: {} }, functions = new Map(), body = [];
  const scopes = [new Map(Object.entries(given).map(([name, type]) => [name, { type, code: `$.${name}` }]))];
  let at = 0, made = 0, returns;
  const peek = (ahead = 0) => tokens[at + ahead]?.text, is = value => peek() === value && tokens[at].kind !== 'float';
  const near = () => tokens.slice(Math.max(0, at - 8), at + 6).map(each => each.text).join(' ');
  const fail = why => { throw new TypeError(`${why}: … ${near()} …`); };
  const take = value => { if (value !== undefined && peek() !== value) fail(`"${value}" 가 와야 합니다`); return tokens[at++]?.text; };
  const maybe = value => is(value) && Boolean(take());
  const find = name => { for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(name)) return scopes[i].get(name); return fail(`"${name}" 을 적은 곳이 없습니다`); };
  const declare = (name, type) => { if (scopes.at(-1).has(name)) fail(`"${name}" 을 두 번 적었습니다`); const code = `${name}_${made++}`; scopes.at(-1).set(name, { type, code }); return code; };

  function binary(sign, a, b) {
    const base = baseOf(a.type), code = (name, type) => ({ type, code: `R.${name}(${a.code},${b.code})` });
    if (['&&', '||'].includes(sign)) return a.type === 'bool' && b.type === 'bool' ? { type: 'bool', code: `(${a.code}${sign}${b.code})` } : fail('참과 거짓만 이을 수 있습니다');
    if (['<', '>', '<=', '>='].includes(sign)) return a.type === b.type && ['int', 'float'].includes(a.type) ? { type: 'bool', code: `(${a.code}${sign}${b.code})` } : fail(`${a.type} ${sign} ${b.type}`);
    if (['==', '!='].includes(sign)) return a.type === b.type ? { type: 'bool', code: `(${sign === '!=' ? '!' : ''}R.equal(${a.code},${b.code}))` } : fail(`${a.type} ${sign} ${b.type}`);
    if (base !== baseOf(b.type) || base === 'bool') return fail(`${a.type} ${sign} ${b.type}`);
    if (sign === '*') {
      const p = square(a.type), q = square(b.type);
      if (p && q) return p === q ? code('matmat', a.type) : fail(`${a.type} * ${b.type}`);
      if (p && many(b.type)) return size(b.type) === p ? code('matvec', b.type) : fail(`${a.type} * ${b.type}`);
      if (q && many(a.type)) return size(a.type) === q ? code('vecmat', a.type) : fail(`${a.type} * ${b.type}`);
    }
    if (square(a.type) || square(b.type)) return fail(`${a.type} ${sign} ${b.type}`);
    if (!many(a.type) && !many(b.type)) return base === 'int' ? { type: 'int', code: sign === '/' ? `Math.trunc(${a.code}/${b.code})` : `(${a.code}${sign}${b.code})` } : { type: 'float', code: `(${a.code}${sign}${b.code})` };
    if (many(a.type) && many(b.type) && a.type !== b.type) return fail(`${a.type} ${sign} ${b.type}`);
    return code({ '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' }[sign], many(a.type) ? a.type : b.type);
  }
  function call(name) {
    const args = [];
    take('(');
    if (!maybe(')')) { do args.push(assignment()); while (maybe(',')); take(')'); }
    const types = args.map(each => each.type), list = args.map(each => each.code).join();
    if (kinds.has(name)) {
      const need = square(name) ? square(name) ** 2 : size(name), have = types.reduce((sum, type) => sum + (square(type) ? square(type) ** 2 : size(type)), 0);
      if (square(name) && square(types[0])) return { type: name, code: `R.shrink(${list},${square(name)})` };
      if (have !== need && !(args.length === 1 && have === 1 && many(name)) && !(args.length === 1 && have > need)) fail(`${name}(${types}) 의 수가 맞지 않습니다`);
      if (need === 1) return { type: name, code: name === 'int' ? `Math.trunc(${list})` : name === 'bool' ? `Boolean(${list})` : `Number(${list})` };
      return { type: name, code: square(name) ? `R.mat(${square(name)},${list})` : `R.vec(${need},${baseOf(name) === 'int'},${list})` };
    }
    if (functions.has(name)) {
      const { type, takes } = functions.get(name);
      if (takes.join() !== types.join()) fail(`${name}(${types}) 는 (${takes}) 를 받습니다`);
      return { type, code: `${name}(${list})` };
    }
    const type = builtins[name]?.(types);
    if (!type) fail(`${name}(${types}) 를 부를 수 없습니다`);
    return { type, code: name === 'texture2D' ? `R.read(${args[0].code},${args[1].code},${args[2]?.code ?? 0})` : name === 'texelFetch' ? `R.fetch(${list})` : `R.${name}(${list})` };
  }
  function primary() {
    const token = tokens[at];
    if (maybe('(')) { const inside = expression(); take(')'); return { type: inside.type, code: `(${inside.code})` }; }
    at++;
    if (token.kind === 'float') return { type: 'float', code: String(Number(token.text)) };
    if (token.kind === 'int') return { type: 'int', code: token.text };
    if (token.text === 'true' || token.text === 'false') return { type: 'bool', code: token.text };
    if (is('(')) return call(token.text);
    const { type, code } = find(token.text);
    return { type, code, place: true };
  }
  function postfix() {
    let value = primary();
    for (;;) {
      if (maybe('.')) {
        const picks = [...take()].map(letter => Math.max('xyzw'.indexOf(letter), 'rgba'.indexOf(letter), 'stpq'.indexOf(letter)));
        if (!many(value.type) || picks.some(i => i < 0 || i >= size(value.type))) fail(`${value.type} 에 없는 성분입니다`);
        value = { type: vec(picks.length, baseOf(value.type)), code: picks.length === 1 ? `${value.code}[${picks[0]}]` : `R.pick(${value.code},[${picks}])`, picks: picks.length > 1 && picks, of: value.code, place: value.place };
      } else if (maybe('[')) {
        const index = expression(); take(']');
        if (index.type !== 'int') fail('차례는 int 입니다');
        const n = square(value.type);
        if (!n && !many(value.type)) fail(`${value.type} 는 차례로 읽을 수 없습니다`);
        value = { type: n ? vec(n) : baseOf(value.type), code: n ? `R.column(${value.code},${index.code})` : `${value.code}[${index.code}]`, place: value.place };
      } else if (is('++') || is('--')) { const sign = take(); value = { type: value.type, code: `${value.code}${sign}` }; } else return value;
    }
  }
  function unary() {
    if (maybe('-')) { const { type, code } = unary(); return { type, code: many(type) || square(type) ? `R.mul(${code},-1)` : `(-${code})` }; }
    if (maybe('+')) return unary();
    if (maybe('!')) { const { type, code } = unary(); if (type !== 'bool') fail('!' + type); return { type, code: `(!${code})` }; }
    return postfix();
  }
  const ranks = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/']];
  function ranked(rank) {
    if (rank === ranks.length) return unary();
    let left = ranked(rank + 1);
    while (ranks[rank].includes(peek())) { const sign = take(); left = binary(sign, left, ranked(rank + 1)); }
    return left;
  }
  function assignment() {
    const left = ranked(0);
    if (maybe('?')) {
      const yes = assignment(); take(':'); const no = assignment();
      if (left.type !== 'bool' || yes.type !== no.type) fail(`${left.type} ? ${yes.type} : ${no.type}`);
      return { type: yes.type, code: `(${left.code}?${yes.code}:${no.code})` };
    }
    if (!['=', '+=', '-=', '*=', '/='].includes(peek())) return left;
    if (!left.place) fail('값을 넣을 수 없는 자리입니다');
    const sign = take(), right = assignment(), value = sign === '=' ? right : binary(sign[0], left, right);
    if (value.type !== left.type) fail(`${left.type} ${sign} ${right.type}`);
    if (left.picks) { if (new Set(left.picks).size < left.picks.length) fail('같은 성분에 두 번 넣습니다'); return { type: left.type, code: `R.put(${left.of},[${left.picks}],${value.code})` }; }
    return { type: left.type, code: `${left.code}=${many(value.type) || square(value.type) ? `R.copy(${value.code})` : value.code}` };
  }
  function expression() { let value = assignment(); while (maybe(',')) { const next = assignment(); value = { type: next.type, code: `(${value.code},${next.code})` }; } return value; }

  const typed = () => { while (['const', 'highp', 'mediump', 'lowp', 'flat', 'in'].includes(peek())) take(); const type = take(); if (!kinds.has(type)) fail(`"${type}" 은 형이 아닙니다`); return type; };
  function variables(type) {
    const list = [];
    do {
      const name = take();
      let first;
      if (maybe('=')) { first = assignment(); if (first.type !== type) fail(`${type} ${name} = ${first.type}`); }
      const code = declare(name, type);
      list.push(`${code}=${first ? many(type) || square(type) ? `R.copy(${first.code})` : first.code : `R.blank('${type}')`}`);
    } while (maybe(','));
    return `let ${list.join()};`;
  }
  function statement() {
    if (is('{')) return block();
    if (maybe('if')) {
      take('('); const test = expression(); take(')');
      if (test.type !== 'bool') fail(`if (${test.type})`);
      const yes = statement();
      return `if(${test.code}){${yes}}${maybe('else') ? `else{${statement()}}` : ''}`;
    }
    if (maybe('for')) {
      scopes.push(new Map()); take('(');
      const first = statement(), test = expression(); take(';'); const step = expression(); take(')');
      const inside = statement(); scopes.pop();
      return `for(${first}${test.code};${step.code}){${inside}}`;
    }
    if (maybe('discard')) { take(';'); return 'throw R.gone;'; }
    if (maybe('return')) {
      if (maybe(';')) { if (returns !== 'void') fail('돌려줄 값이 없습니다'); return 'return;'; }
      const value = expression(); take(';');
      if (value.type !== returns) fail(`${returns} 를 돌려주는 함수가 ${value.type} 를 돌려줍니다`);
      return `return ${value.code};`;
    }
    const code = kinds.has(peek()) && peek(1) !== '(' || ['const', 'highp', 'mediump', 'lowp'].includes(peek()) ? variables(typed()) : expression().code + ';';
    if (tokens[at - 1].text !== ';') take(';');
    return code;
  }
  function block() { take('{'); scopes.push(new Map()); let code = ''; while (!maybe('}')) code += maybe(';') ? '' : statement(); scopes.pop(); return `{${code}}`; }

  while (at < tokens.length) {
    if (maybe('precision')) { take(); take(); take(';'); continue; }
    const kind = ['uniform', 'attribute', 'varying'].find(name => is(name) || peek() === 'flat' && peek(1) === name);
    if (kind) {
      while (take() !== kind) { /* flat */ }
      const type = typed();
      do { const name = take(); names[kind][name] = type; scopes[0].set(name, { type, code: `$.${name}` }); } while (maybe(','));
      take(';');
      continue;
    }
    const type = typed();
    if (peek(1) !== '(') { body.push(variables(type)); take(';'); continue; }
    const name = take(), takes = [], params = [];
    take('('); scopes.push(new Map());
    if (is('void')) take();
    if (!maybe(')')) { do { const each = typed(); takes.push(each); params.push(declare(take(), each)); } while (maybe(',')); take(')'); }
    functions.set(name, { type, takes }); returns = type;
    // 받은 벡터를 안에서 고쳐도 부른 쪽의 값은 그대로다.
    body.push(`function ${name}(${params}){${params.map((param, i) => many(takes[i]) ? `${param}=R.copy(${param});` : '').join('')}${block()}}`);
    scopes.pop();
  }
  if (functions.get('main')?.type !== 'void') throw new TypeError('main 이 없습니다');
  // 함수와 상수는 한 번만 짓고 값의 묶음만 바꿔 부른다.
  const run = new Function('R', `let $;${body.join('\n')}\nreturn values=>{$=values;main();};`);
  return { names, run };
}
