// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 셰이더 글을 JS로 옮겨 GPU 없이 돌린다. 화소 하나가 그림을 몇 번 읽는지, 정점이 줄을 어디에 놓는지 실제 값으로 센다. 읽지 못하는 글은 에러다.
import { ShaderChunk } from 'three';

const sizes = { vec2: 2, vec3: 3, vec4: 4, ivec2: 2, ivec3: 3, ivec4: 4, uvec2: 2, uvec3: 3, uvec4: 4, bvec2: 2, bvec3: 3, bvec4: 4 }, squares = { mat2: 2, mat3: 3, mat4: 4 };
const scalars = new Set(['float', 'int', 'uint', 'bool']), qualifiers = new Set(['const', 'in', 'out', 'inout', 'uniform', 'varying', 'attribute', 'highp', 'mediump', 'lowp', 'flat', 'smooth', 'centroid', 'layout', 'precise', 'invariant']);
const isVec = type => type in sizes, isMat = type => type in squares, plain = type => type.replace(/^[iub](?=vec)/, '');

/* ---------- 앞 처리: include, 되풀이 펼치기, #if, #define ---------- */
const include = text => text.replace(/^[ \t]*#include +<([\w./-]+)>/gm, (_, name) => { if (ShaderChunk[name] === undefined) throw new Error(`#include <${name}> 를 찾지 못했습니다`); return include(ShaderChunk[name]); });
const constant = (text, defines) => Number(defines.get(text)?.body ?? text);

function expand(line, defines, busy = new Set()) {
  return line.replace(/\b[A-Za-z_]\w*\b/g, (name, at, whole) => defines.has(name) && !busy.has(name) && !defines.get(name).args ? expand(defines.get(name).body, defines, new Set([...busy, name])) : name)
    .replace(/\b([A-Za-z_]\w*)\s*\(/g, (head, name, at) => defines.get(name)?.args && !busy.has(name) ? '\u0001' + name + '(' : head)
    .replace(/^[^]*$/, text => {
      for (let at; (at = text.lastIndexOf('\u0001')) >= 0;) {
        const open = text.indexOf('(', at), name = text.slice(at + 1, open), given = [''];
        let deep = 1, i = open + 1;
        for (; deep; i++) { const c = text[i]; if (c === undefined) throw new Error(`매크로 ${name} 의 괄호가 닫히지 않았습니다`); if (c === '(') deep++; if (c === ')' && !--deep) break; if (c === ',' && deep === 1) given.push(''); else given[given.length - 1] += c; }
        const { args, body } = defines.get(name);
        text = text.slice(0, at) + expand(body.replace(/\b[A-Za-z_]\w*\b/g, word => args.includes(word) ? given[args.indexOf(word)].trim() : word), defines, new Set([...busy, name])) + text.slice(i + 1);
      }
      return text;
    });
}
function truth(text, defines) {
  const told = expand(text.replace(/\bdefined\s*(?:\(\s*(\w+)\s*\)|(\w+))/g, (_, a, b) => defines.has(a ?? b) ? '1' : '0'), defines).replace(/\b[A-Za-z_]\w*\b/g, '0');
  if (!/^[\d\s.()!&|<>=+\-*/%]*$/.test(told)) throw new Error('#if 를 읽지 못했습니다: ' + text);
  return Boolean(Function(`return (${told || 0})`)());
}
/** include 를 펴고, 켜진 줄만 남긴다. `given` 은 재질과 렌더러가 정하는 define 이다. */
export function prepared(text, given = {}) {
  const defines = new Map(Object.entries(given).filter(([, body]) => body !== false && body !== undefined).map(([name, body]) => [name, { body: String(body === true ? '' : body) }]));
  text = include(text).replace(/\/\*[^]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '').replace(/\\\n/g, ' ')
    .replace(/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\w+)\s*;\s*i\s*<\s*(\w+)\s*;\s*i\s*\+\+\s*\)\s*{([^]+?)}\s+#pragma unroll_loop_end/g, (_, from, to, body) => {
      let all = '';
      for (let i = constant(from, defines); i < constant(to, defines); i++) all += body.replace(/\[\s*i\s*\]/g, `[ ${i} ]`).replace(/UNROLLED_LOOP_INDEX/g, i);
      return all;
    });
  const out = [], stack = [];
  let open = true, waiting = [];
  // 매크로는 적힌 자리부터 #undef 까지만 산다. 매크로가 바뀔 때마다 그때까지의 줄을 편다.
  const flush = () => { if (waiting.length) out.push(expand(waiting.join('\n'), defines)); waiting = []; };
  for (const line of text.split('\n')) {
    const [, word, rest = ''] = /^\s*#\s*(\w+)\s*(.*)$/.exec(line) ?? [];
    if (!word) { if (open) waiting.push(line); continue; }
    if (word === 'if' || word === 'ifdef' || word === 'ifndef') { const yes = open && (word === 'if' ? truth(rest, defines) : defines.has(rest.trim()) === (word === 'ifdef')); stack.push({ open, done: yes }); open = yes; }
    else if (word === 'elif' || word === 'else') { const top = stack.at(-1), yes = top.open && !top.done && (word === 'else' || truth(rest, defines)); top.done ||= yes; open = yes; }
    else if (word === 'endif') open = stack.pop().open;
    else if (open && word === 'define') { flush(); const [, name, args, body] = /^(\w+)(\([^)]*\))?\s*(.*)$/.exec(rest); defines.set(name, { args: args?.slice(1, -1).split(',').map(each => each.trim()), body: body.trim() }); }
    else if (open && word === 'undef') { flush(); defines.delete(rest.trim()); }
  }
  flush();
  return out.join('\n');
}

/* ---------- 글을 읽어 JS로 옮긴다 ---------- */
const token = /\s*(?:(\d+\.\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+|0[xX][\da-fA-F]+|\d+)([uUfF]?)|([A-Za-z_]\w*)|(\+\+|--|<<=|>>=|<<|>>|<=|>=|==|!=|&&|\|\||\^\^|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|[-+*/%<>=!&|^~?:;,.(){}[\]]))/y;
function split(text) {
  const all = [];
  token.lastIndex = 0;
  for (let at = 0; at < text.length;) {
    if (!/\S/.test(text.slice(at))) break;
    token.lastIndex = at;
    const found = token.exec(text);
    if (!found) throw new Error('읽지 못한 글자: ' + text.slice(at, at + 40));
    at = token.lastIndex;
    const [, number, mark, name, sign] = found;
    all.push(number !== undefined ? { number, type: mark && /[uU]/.test(mark) ? 'uint' : /[.eE]/.test(number) && !/^0[xX]/.test(number) || /[fF]/.test(mark) ? 'float' : 'int' } : name ? { name } : { sign });
  }
  return all;
}
const levels = [['||'], ['^^'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
const wide = 'sin cos tan asin acos atan sinh cosh tanh exp log exp2 log2 sqrt inversesqrt abs sign floor ceil trunc round roundEven fract mod min max clamp mix step smoothstep pow radians degrees dFdx dFdy fwidth'.split(' ');
const reads = new Set('texture2D texture texture2DLodEXT textureLod texture2DGradEXT textureGrad texelFetch textureCube textureCubeLodEXT texture2DProj textureProj textureGather texture2DLod'.split(' '));
const built = { gl_Position: 'vec4', gl_PointSize: 'float', gl_FragCoord: 'vec4', gl_FrontFacing: 'bool', gl_PointCoord: 'vec2', gl_FragColor: 'vec4', gl_FragDepth: 'float', gl_InstanceID: 'int', gl_VertexID: 'int', gl_DrawID: 'int' };
const blank = (type, structs) => type.array !== undefined ? `Array.from({length:${type.array}},()=>(${blank(type.of, structs)}))` : scalars.has(type) ? type === 'bool' ? 'false' : '0' : isVec(type) ? `[${Array(sizes[type]).fill(0)}]`
  : isMat(type) ? `[${Array.from({ length: squares[type] ** 2 }, (_, i) => i % (squares[type] + 1) ? 0 : 1)}]` : structs.has(type) ? `{${[...structs.get(type)].map(([name, each]) => `${name}:${blank(each, structs)}`)}}` : 'null';

class Reader {
  constructor(text) { this.tokens = split(text); this.at = 0; this.structs = new Map(); this.functions = new Map(); this.scopes = [new Map(Object.entries(built).map(([name, type]) => [name, { type, js: name }]))]; this.globals = []; this.count = 0; }
  get now() { return this.tokens[this.at] ?? {}; }
  is(sign) { const { sign: own, name } = this.now; return (own ?? name) === sign; }
  take(sign) { if (this.is(sign)) { this.at++; return true; } return false; }
  need(sign) { if (!this.take(sign)) throw new Error(`'${sign}' 자리에 ${JSON.stringify(this.tokens.slice(this.at, this.at + 8).map(each => each.number ?? each.name ?? each.sign).join(' '))}`); }
  isType(name) { return name === 'void' || scalars.has(name) || isVec(name) || isMat(name) || /^[iu]?sampler/.test(name ?? '') || this.structs.has(name); }
  word() { const { name } = this.now; if (!name) this.need('이름'); this.at++; return name; }
  find(name) { for (let i = this.scopes.length - 1; i >= 0; i--) { const found = this.scopes[i].get(name); if (found) return found; } throw new Error(`모르는 이름 ${name}`); }
  own(name, type) { const js = name + '$' + this.count++, each = { type, js }; this.scopes.at(-1).set(name, each); return each; }
  type() {
    const marks = new Set();
    for (; qualifiers.has(this.now.name);) { const mark = this.word(); marks.add(mark); if (mark === 'layout') { this.need('('); while (!this.take(')')) this.at++; } }
    let type = this.word();
    if (type === 'struct') { type = this.struct(); } else if (!this.isType(type)) throw new Error(`모르는 형 ${type}`);
    return { type: this.array(type), marks };
  }
  array(type) { if (!this.take('[')) return type; const size = this.is(']') ? undefined : Function('return ' + this.expression().js)(); this.need(']'); return { array: size, of: this.array(type) }; }
  struct() {
    const name = this.word(), fields = new Map();
    this.need('{');
    while (!this.take('}')) { const { type } = this.type(); do { const field = this.word(); fields.set(field, this.array(type)); } while (this.take(',')); this.need(';'); }
    this.structs.set(name, fields);
    return name;
  }

  program() {
    const out = [];
    while (this.at < this.tokens.length) {
      if (this.take(';')) continue;
      if (this.is('precision')) { while (!this.take(';')) this.at++; continue; }
      const { type, marks } = this.type();
      if (this.take(';')) continue;
      const name = this.word();
      if (this.take('(')) { out.push(this.method(name, type)); continue; }
      let first = name;
      do { const word = first ?? this.word(); first = undefined; const each = this.array(type), kept = { type: each, js: word + '$g' }; const start = this.take('=') ? this.cast(this.comma1(), each) : blank(each, this.structs); this.scopes[0].set(word, kept); this.globals.push({ name: word, type: each, marks, js: kept.js }); out.push(`let ${kept.js}=${start};`); } while (this.take(','));
      this.need(';');
    }
    return out.join('\n');
  }
  method(name, type) {
    const given = [];
    this.scopes.push(new Map());
    while (!this.take(')')) {
      if (this.take('void')) continue;
      const { type: each, marks } = this.type(), word = this.now.name ? this.word() : '_', full = this.array(each);
      given.push({ type: full, out: marks.has('out') || marks.has('inout'), js: this.own(word, full).js });
      this.take(',');
    }
    const key = name + '(' + given.map(({ type }) => type.of ? 'array' : type) + ')', known = this.functions.get(name) ?? [], js = known.find(each => each.key === key)?.js ?? name + '$' + this.count++;
    if (!known.some(each => each.key === key)) this.functions.set(name, [...known, { key, js, type, given }]);
    if (this.take(';')) { this.scopes.pop(); return ''; }
    const outs = given.filter(each => each.out).map(each => each.js);
    this.returns = value => outs.length ? `return [${[value ?? 'undefined', ...outs]}];` : `return ${value ?? ''};`; this.result = type;
    const body = this.block();
    this.scopes.pop();
    return `function ${js}(${given.map(each => each.js)}){${body}${outs.length ? this.returns() : ''}}`;
  }
  block() { this.need('{'); this.scopes.push(new Map()); let out = ''; while (!this.take('}')) out += this.statement(); this.scopes.pop(); return out; }
  statement() {
    if (this.is('{')) return `{${this.block()}}`;
    if (this.take(';')) return '';
    if (this.take('if')) { this.need('('); const ask = this.expression(); this.need(')'); const yes = this.statement(), no = this.take('else') ? this.statement() : ''; return `if(${ask.js}){${yes}}${no && `else{${no}}`}`; }
    if (this.take('for')) { this.need('('); this.scopes.push(new Map()); const first = this.statement(), ask = this.is(';') ? 'true' : this.expression().js; this.need(';'); const step = this.is(')') ? '' : this.expression().js; this.need(')'); const body = this.statement(); this.scopes.pop(); return `{${first}for(;${ask};${step}){${body}}}`; }
    if (this.take('while')) { this.need('('); const ask = this.expression().js; this.need(')'); return `while(${ask}){${this.statement()}}`; }
    if (this.take('return')) { if (this.take(';')) return this.returns(); const value = this.cast(this.expression(), this.result); this.need(';'); return this.returns(value); }
    if (this.take('discard')) { this.need(';'); return 'throw $.gone;'; }
    if (this.take('break')) { this.need(';'); return 'break;'; }
    if (this.take('continue')) { this.need(';'); return 'continue;'; }
    const after = this.tokens[this.at + 1];
    if (qualifiers.has(this.now.name) || this.isType(this.now.name) && (after?.name || after?.sign === '[')) {
      const { type } = this.type();
      let out = '';
      do { const word = this.word(), each = this.array(type), start = this.take('=') ? this.cast(this.comma1(), each) : blank(each, this.structs); out += `let ${this.own(word, each).js}=${start};`; } while (this.take(','));
      this.need(';');
      return out;
    }
    const each = this.expression();
    this.need(';');
    return each.js + ';';
  }

  /** 값을 넣을 형으로 바꾼다. 다른 자리의 벡터는 베껴 둔다. */
  cast({ js, type, place }) { return place && !scalars.has(type) ? `$.copy(${js})` : js; }
  expression() { let each = this.comma1(); while (this.take(',')) { const next = this.comma1(); each = { js: `(${each.js},${next.js})`, type: next.type }; } return each; }
  comma1() {
    const left = this.ternary(), { sign } = this.now;
    if (!/^(?:[-+*/%&|^]|<<|>>)?=$/.test(sign ?? '')) return left;
    this.at++;
    const right = this.comma1(), value = sign === '=' ? right : this.binary(sign.slice(0, -1), left, right);
    return { js: this.put(left, this.cast(value)), type: left.type };
  }
  /** `left` 자리에 넣는 JS. 여러 칸을 고른 자리(p.xz)에는 칸마다 넣는다. */
  put(left, value) {
    if (left.picks) return left.picks.length === 1 ? `(${left.base.js}[${left.picks[0]}]=${value})` : `$.put(${left.base.js},[${left.picks}],${value})`;
    if (left.column) return `$.column(${left.column.base.js},${left.column.at},${left.column.size},${value})`;
    if (!left.place) throw new Error('넣을 수 없는 자리');
    return `(${left.js}=${value})`;
  }
  ternary() {
    const ask = this.level(0);
    if (!this.take('?')) return ask;
    const yes = this.comma1();
    this.need(':');
    const no = this.comma1();
    return { js: `(${ask.js}?${this.cast(yes)}:${this.cast(no)})`, type: yes.type };
  }
  level(i) {
    if (i === levels.length) return this.unary();
    let left = this.level(i + 1);
    while (levels[i].includes(this.now.sign)) { const { sign } = this.now; this.at++; left = this.binary(sign, left, this.level(i + 1)); }
    return left;
  }
  binary(sign, a, b) {
    if (['&&', '||'].includes(sign)) return { js: `(${a.js}${sign}${b.js})`, type: 'bool' };
    if (sign === '^^') return { js: `(${a.js}!==${b.js})`, type: 'bool' };
    if (['<', '>', '<=', '>='].includes(sign)) return { js: `(${a.js}${sign}${b.js})`, type: 'bool' };
    if (['==', '!='].includes(sign)) return { js: scalars.has(a.type) ? `(${a.js}${sign}=${b.js})` : `(${sign === '!=' ? '!' : ''}$.same(${a.js},${b.js}))`, type: 'bool' };
    if (scalars.has(a.type) && scalars.has(b.type)) { const whole = a.type !== 'float' && b.type !== 'float', out = `(${a.js}${sign}${b.js})`; return { js: whole && sign === '/' ? `Math.trunc${out}` : out, type: whole ? a.type : 'float' }; }
    if (sign === '*' && (isMat(a.type) || isMat(b.type)) && !scalars.has(a.type) && !scalars.has(b.type)) {
      const n = squares[a.type] ?? squares[b.type];
      return isMat(a.type) && isMat(b.type) ? { js: `$.mm(${a.js},${b.js},${n})`, type: a.type } : isMat(a.type) ? { js: `$.mv(${a.js},${b.js},${n})`, type: b.type } : { js: `$.vm(${a.js},${b.js},${n})`, type: a.type };
    }
    const type = scalars.has(a.type) ? b.type : a.type, whole = /^[iu]vec/.test(type);
    return { js: `$.each((a,b)=>${whole && sign === '/' ? 'Math.trunc(a/b)' : `a${sign}b`},${a.js},${b.js})`, type };
  }
  unary() {
    const { sign } = this.now;
    if (sign === '+') { this.at++; return this.unary(); }
    if (sign === '-' || sign === '!' || sign === '~') { this.at++; const each = this.unary(); return { js: scalars.has(each.type) ? `(${sign}${each.js})` : `$.each(a=>${sign}a,${each.js})`, type: each.type }; }
    if (sign === '++' || sign === '--') { this.at++; const each = this.unary(); return { js: this.put(each, `${each.js}${sign[0]}1`), type: each.type }; }
    return this.postfix();
  }
  postfix() {
    let each = this.primary();
    for (;;) {
      if (this.take('.')) {
        const name = this.word(), fields = this.structs.get(each.type);
        if (each.type.of) { this.need('('); this.need(')'); each = { js: `${each.js}.length`, type: 'int' }; continue; }
        if (fields) { each = { js: `${each.js}.${name}`, type: fields.get(name), place: true }; continue; }
        if (scalars.has(each.type)) { each = { js: name.length > 1 ? `$.fill(${each.js},${name.length})` : each.js, type: name.length > 1 ? 'vec' + name.length : each.type }; continue; }
        const picks = [...name].map(letter => ['xyzw', 'rgba', 'stpq'].map(set => set.indexOf(letter)).find(at => at >= 0)), base = each.picks ? { js: each.base.js, map: each.picks } : { js: each.js }, real = picks.map(at => base.map ? base.map[at] : at);
        const head = each.type.replace(/vec\d/, ''), type = picks.length === 1 ? { '': 'float', i: 'int', u: 'uint', b: 'bool' }[head] : head + 'vec' + picks.length;
        each = { js: picks.length === 1 ? `${base.js}[${real[0]}]` : `$.pick(${base.js},[${real}])`, type, base, picks: real };
        continue;
      }
      if (this.take('[')) {
        const at = this.expression().js;
        this.need(']');
        if (each.type.of) each = { js: `${each.js}[$.within(${at},${each.js}.length)]`, type: each.type.of, place: true };
        else if (isMat(each.type)) { const size = squares[each.type]; each = { js: `$.col(${each.js},${at},${size})`, type: 'vec' + size, column: { base: each, at, size } }; }
        else { const head = each.type.replace(/vec\d/, ''); each = { js: `${each.js}[${at}]`, type: { '': 'float', i: 'int', u: 'uint', b: 'bool' }[head], place: true }; }
        continue;
      }
      if (this.is('++') || this.is('--')) { const { sign } = this.now; this.at++; each = { js: this.put(each, `${each.js}${sign[0]}1`), type: each.type }; continue; }
      return each;
    }
  }
  primary() {
    const { number, type, name } = this.now;
    if (number !== undefined) { this.at++; return { js: String(Number(number)), type }; }
    if (this.take('(')) { const each = this.expression(); this.need(')'); return { ...each, js: `(${each.js})`, picks: undefined, place: undefined }; }
    if (name === 'true' || name === 'false') { this.at++; return { js: name, type: 'bool' }; }
    this.at++;
    if (this.isType(name) && this.is('[')) { const full = this.array(name); this.need('('); const given = this.given(); return { js: `[${given.map(each => this.cast(each))}]`, type: { array: given.length, of: full.of } }; }
    if (!this.is('(')) { const { js, type } = this.find(name); return { js, type, place: true }; }
    this.need('(');
    const given = this.given();
    return this.isType(name) ? this.construct(name, given) : this.call(name, given);
  }
  given() { const all = []; while (!this.take(')')) { all.push(this.comma1()); this.take(','); } return all; }
  construct(name, given) {
    const fields = this.structs.get(name);
    if (fields) return { js: `{${[...fields.keys()].map((field, i) => `${field}:${this.cast(given[i])}`)}}`, type: name };
    const [first] = given, all = given.map(each => each.js);
    if (scalars.has(name)) { const value = scalars.has(first.type) ? first.js : `${first.js}[0]`; return { js: name === 'float' ? `Number(${value})` : name === 'bool' ? `Boolean(${value})` : name === 'uint' ? `(Math.trunc(${value})>>>0)` : `Math.trunc(${value})`, type: name }; }
    if (isMat(name)) return { js: given.length === 1 ? scalars.has(first.type) ? `$.diagonal(${first.js},${squares[name]})` : `$.resize(${first.js},${squares[first.type]},${squares[name]})` : `$.flat(${all})`, type: name };
    const whole = /^[iu]/.test(name) && given.some(each => !/^[iu]/.test(each.type)), js = given.length === 1 && scalars.has(first.type) ? `$.fill(${first.js},${sizes[name]})` : `$.flat(${all}).slice(0,${sizes[name]})`;
    return { js: whole ? `$.each(Math.trunc,${js})` : js, type: name };
  }
  call(name, given) {
    const all = given.map(each => each.js), same = this.functions.get(name);
    if (same) {
      const key = name + '(' + given.map(({ type }) => type.of ? 'array' : type) + ')', found = same.find(each => each.key === key) ?? same.find(each => each.given.length === given.length);
      if (!found) throw new Error(`${key} 를 찾지 못했습니다`);
      const js = `${found.js}(${given.map((each, i) => found.given[i].out ? each.js : this.cast(each))})`, outs = found.given.map((each, i) => each.out && i).filter(i => i !== false);
      return { js: outs.length ? `(()=>{const r=${js};${outs.map((i, at) => this.put(given[i], `r[${at + 1}]`) + ';').join('')}return r[0];})()` : js, type: found.type };
    }
    const type = given.reduce((type, each) => scalars.has(type) && !scalars.has(each.type) ? each.type : type, given[0]?.type);
    if (reads.has(name)) return { js: `$.read(${JSON.stringify(name)},${all})`, type: /Shadow$/.test(given[0].type) && name !== 'textureGather' ? 'float' : /^[iu]/.test(given[0].type) ? given[0].type[0] + 'vec4' : 'vec4' };
    if (wide.includes(name)) return { js: `$.each($.${name},${all})`, type: plain(type) === type && !['int', 'uint'].includes(type) || ['abs', 'sign', 'min', 'max', 'clamp', 'mix'].includes(name) ? type : 'float' };
    const own = { length: 'float', distance: 'float', dot: 'float', determinant: 'float', cross: 'vec3', textureSize: 'ivec2', any: 'bool', all: 'bool', isnan: 'bool', isinf: 'bool', floatBitsToInt: 'int', floatBitsToUint: 'uint', intBitsToFloat: 'float', uintBitsToFloat: 'float', packHalf2x16: 'uint', unpackHalf2x16: 'vec2' }[name]
      ?? (['normalize', 'reflect', 'refract', 'faceforward', 'transpose', 'inverse', 'matrixCompMult', 'not'].includes(name) ? given[0].type : ['lessThan', 'greaterThan', 'lessThanEqual', 'greaterThanEqual', 'equal', 'notEqual'].includes(name) ? 'b' + plain(given[0].type) : undefined);
    if (!own) throw new Error(`모르는 함수 ${name}(${given.map(({ type }) => type.of ? 'array' : type)})`);
    return { js: `$.${name}(${all})`, type: own };
  }
}

/* ---------- 돌릴 때 쓰는 셈 ---------- */
/** `f` 를 칸마다 부른다. 받은 인자만 넘긴다. max 와 min 은 없는 인자가 하나라도 섞이면 수가 아닌 값을 준다. */
const each1 = (f, a, b, c) => {
  const la = a?.length, lb = b?.length, lc = c?.length, n = la ?? lb ?? lc, out = [];
  if (b === undefined) { if (n === undefined) return f(a); for (let i = 0; i < n; i++) out.push(f(a[i])); return out; }
  if (c === undefined) { if (n === undefined) return f(a, b); for (let i = 0; i < n; i++) out.push(f(la ? a[i] : a, lb ? b[i] : b)); return out; }
  if (n === undefined) return f(a, b, c);
  for (let i = 0; i < n; i++) out.push(f(la ? a[i] : a, lb ? b[i] : b, lc ? c[i] : c));
  return out;
};
/** 수의 목록을 한 겹으로 잇는다. 꼭짓점 하나에 몇십 번씩 불러 `Array.prototype.flat` 을 쓰지 않는다. */
const join = (...all) => { const out = []; for (const each of all) if (typeof each === 'object' && each.length !== undefined) for (let i = 0; i < each.length; i++) out.push(each[i]); else out.push(each); return out; };
/** 행렬에 벡터를 곱한다. 넷과 셋은 풀어 적는다. */
const mv = (m, v, n) => {
  if (n === 4) { const [x, y, z, w] = v; return [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w, m[3] * x + m[7] * y + m[11] * z + m[15] * w]; }
  if (n === 3) { const [x, y, z] = v; return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]; }
  return [m[0] * v[0] + m[2] * v[1], m[1] * v[0] + m[3] * v[1]];
};
const dot = (a, b) => { if (a.length === undefined) return a * b; let sum = 0; for (let i = 0; i < a.length; i++) sum += a[i] * b[i]; return sum; }, length = a => Math.sqrt(dot(a, a));
const clamp = (x, a, b) => Math.min(Math.max(x, a), b), compare = f => (a, b) => a.map((x, i) => f(x, b[i]));
const { sin, cos, tan, asin, acos, sinh, cosh, tanh, exp, log, log2, sqrt, abs, sign, floor, ceil, trunc, min, max, pow } = Math;
const math = {
  gone: Symbol('discard'), each: each1, dot, length,
  sin, cos, tan, asin, acos, sinh, cosh, tanh, exp, log, log2, sqrt, abs, sign, floor, ceil, trunc, min, max, pow, clamp,
  atan: (y, x) => x === undefined ? Math.atan(y) : Math.atan2(y, x), exp2: x => 2 ** x, inversesqrt: x => 1 / sqrt(x), round: Math.round, roundEven: Math.round, fract: x => x - floor(x), mod: (x, y) => x - y * floor(x / y),
  mix: (a, b, t) => typeof t === 'boolean' ? t ? b : a : a + (b - a) * t, step: (edge, x) => x < edge ? 0 : 1, smoothstep: (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); },
  radians: x => x * Math.PI / 180, degrees: x => x * 180 / Math.PI, dFdx: () => .01, dFdy: () => .01, fwidth: () => .02,
  copy: a => typeof a !== 'object' || a === null ? a : Array.isArray(a) ? typeof a[0] === 'object' ? a.map(math.copy) : a.slice() : a.isTexture ? a : Object.fromEntries(Object.entries(a).map(([name, value]) => [name, math.copy(value)])),
  flat: join, fill: (x, n) => new Array(n).fill(x), pick: (a, at) => { const out = []; for (let k = 0; k < at.length; k++) out.push(a[at[k]]); return out; }, put: (a, at, value) => { for (let k = 0; k < at.length; k++) a[at[k]] = value[k]; return value; },
  same: (a, b) => a.every((x, i) => x === b[i]), within: (i, n) => clamp(Math.trunc(i), 0, n - 1) || 0,
  col: (m, i, n) => m.slice(i * n, i * n + n), column: (m, i, n, value) => { for (let k = 0; k < n; k++) m[i * n + k] = value[k]; return value; },
  diagonal: (x, n) => Array.from({ length: n * n }, (_, i) => i % (n + 1) ? 0 : x), resize: (m, from, to) => { const out = []; for (let c = 0; c < to; c++) for (let r = 0; r < to; r++) out.push(c < from && r < from ? m[c * from + r] : Number(c === r)); return out; },
  mm: (a, b, n) => Array.from({ length: n * n }, (_, i) => { let sum = 0; for (let k = 0; k < n; k++) sum += a[k * n + i % n] * b[floor(i / n) * n + k]; return sum; }),
  mv, vm: (v, m, n) => Array.from({ length: n }, (_, c) => dot(v, m.slice(c * n, c * n + n))),
  distance: (a, b) => length(each1((x, y) => x - y, a, b)), cross: ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d], normalize: a => { const long = length(a) || 1; return each1(x => x / long, a); },
  reflect: (i, n) => { const d = 2 * dot(n, i); return each1((x, y) => x - d * y, i, n); }, refract: i => i.slice(), faceforward: (n, i, ref) => dot(ref, i) < 0 ? n.slice() : each1(x => -x, n),
  transpose: m => { const n = sqrt(m.length); return m.map((_, i) => m[i % n * n + floor(i / n)]); }, inverse: m => { const n = sqrt(m.length), rows = Array.from({ length: n }, (_, r) => [...Array.from({ length: n }, (_, c) => m[c * n + r]), ...Array.from({ length: n }, (_, c) => Number(c === r))]);
    for (let i = 0; i < n; i++) { let p = i; for (let r = i; r < n; r++) if (abs(rows[r][i]) > abs(rows[p][i])) p = r; [rows[i], rows[p]] = [rows[p], rows[i]]; const by = rows[i][i] || 1; rows[i] = rows[i].map(x => x / by); for (let r = 0; r < n; r++) if (r !== i) { const by = rows[r][i]; rows[r] = rows[r].map((x, k) => x - by * rows[i][k]); } }
    return m.map((_, i) => rows[i % n][n + floor(i / n)]); }, determinant: () => 1, matrixCompMult: (a, b) => each1((x, y) => x * y, a, b),
  lessThan: compare((a, b) => a < b), greaterThan: compare((a, b) => a > b), lessThanEqual: compare((a, b) => a <= b), greaterThanEqual: compare((a, b) => a >= b), equal: compare((a, b) => a === b), notEqual: compare((a, b) => a !== b),
  any: a => a.some(Boolean), all: a => a.every(Boolean), not: a => a.map(x => !x), isnan: x => Number.isNaN(x), isinf: x => abs(x) === Infinity, textureSize: texture => [texture?.image?.width ?? 1, texture?.image?.height ?? 1],
  floatBitsToInt: x => new Int32Array(Float32Array.of(x).buffer)[0], floatBitsToUint: x => new Uint32Array(Float32Array.of(x).buffer)[0], intBitsToFloat: x => new Float32Array(Int32Array.of(x).buffer)[0], uintBitsToFloat: x => new Float32Array(Uint32Array.of(x).buffer)[0],
  packHalf2x16: () => 0, unpackHalf2x16: () => [0, 0],
};

/** 그림에서 읽은 값. 자료 그림은 그 칸의 값을, 화면에 그려 만드는 그림과 여러 장을 겹친 그림은 `other` 를 준다. */
function sampled(texture, name, uv, other) {
  const { data, width, height = 1 } = texture?.image ?? {};
  if (!data?.length || !width || !uv?.length || texture.isDataArrayTexture) return other;
  const wide = data.length / width / height, integer = name === 'texelFetch', whole = data instanceof Uint8Array || data instanceof Uint8ClampedArray ? 255 : 1;
  const spot = (t, n) => integer ? clamp(t, 0, n - 1) : clamp(floor((texture.wrapS === 1000 ? t - floor(t) : t) * n), 0, n - 1) || 0, at = (spot(uv[1], height) * width + spot(uv[0], width)) * wide;
  return [0, 1, 2, 3].map(i => i < wide ? data[at + i] / whole : i === 3 ? 1 : 0);
}

/** 셰이더 글 하나를 돌릴 수 있게 옮긴다. `text` 는 `prepared` 를 거친 글이다. 답의 `run(값들)` 은 한 번 돌려 끝값과 읽은 그림의 목록을 준다. */
export function shader(text) {
  const reader = new Reader(text), body = reader.program(), main = reader.functions.get('main')?.[0].js;
  if (!main) throw new Error('main 이 없습니다');
  const names = [...reader.globals.map(({ name, js }) => [name, js]), ...Object.keys(built).map(name => [name, name])], reads = [], hashes = [], runtime = Object.create(math);
  let filler = [.5, .5, .5, 1];
  runtime.read = (name, texture, uv) => { reads.push({ texture, uv: uv?.slice?.() ?? uv, name }); const value = name === 'textureGather' ? [.5, .5, .5, .5] : sampled(texture, name, uv, filler); return texture?.compareFunction || texture?.isDepthTexture && !Array.isArray(uv) ? value[0] : value.slice(); };
  // 큰 수의 소수 자리를 쓰는 셈은 그림 없이 만드는 잡음이다.
  runtime.fract = x => { if (abs(x) > 64) hashes.push(x); return x - floor(x); };
  const made = Function('$', `${Object.entries(built).map(([name, type]) => `let ${name}=${blank(type, new Map())};`).join('')}\n${body}\nreturn {main:${main},set:{${names.map(([name, js]) => `${name}:v=>{${js}=v}`)}},get:{${names.map(([name, js]) => `${name}:()=>${js}`)}}};`)(runtime);
  return {
    /** 바깥에서 받는 값: `uniform`, `attribute`, 그리고 정점에서 화소로 넘기는 값. */
    globals: reader.globals,
    get: name => made.get[name]?.(),
    set(name, value) { made.set[name]?.(value); },
    /** 한 번 돌린다. `fill` 은 화면에 그려 만드는 그림에서 읽은 것으로 치는 값이다. `reads` 는 읽은 그림과 자리, `hashes` 는 잡음을 만든 수다. */
    run(fill = filler) {
      filler = fill; reads.length = hashes.length = 0;
      let gone = false;
      try { made.main(); } catch (error) { if (error !== math.gone) throw error; gone = true; }
      return { reads: reads.slice(), hashes: hashes.slice(), gone };
    },
  };
}
