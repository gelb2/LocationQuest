// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// CSS 파일에서 요소 하나의 자리 값을 브라우저 없이 셈한다. 전투 화면의 단추 자리를 셈하는 데 쓰는 문법만 안다. 모르는 조건이나 단위를 만나면 오류를 낸다.

/** 괄호 밖의 `mark` 로 나눈다. */
function pieces(text, mark) {
  const found = [''];
  let depth = 0;
  for (const letter of text) {
    if ('([{'.includes(letter)) depth++; else if (')]}'.includes(letter)) depth--;
    if (!depth && (mark === ' ' ? /\s/.test(letter) : letter === mark)) found.push(''); else found[found.length - 1] += letter;
  }
  return found.map(each => each.trim()).filter(Boolean);
}

/** 규칙을 적힌 차례대로 편다. 움직임과 글꼴의 묶음은 버린다. */
export function rulesOf(text) {
  const rules = [];
  function read(body, given) {
    let at = 0;
    while (at < body.length) {
      const open = body.indexOf('{', at);
      if (open < 0) return;
      let depth = 1, end = open + 1;
      for (; depth; end++) if (body[end] === '{') depth++; else if (body[end] === '}') depth--;
      const head = body.slice(at, open).split(';').at(-1).trim(), inside = body.slice(open + 1, end - 1);
      at = end;
      if (/^@(container|media)/.test(head)) read(inside, [...given, head]);
      else if (!head.startsWith('@')) rules.push({ selectors: pieces(head, ','), given, values: valuesOf(inside) });
    }
  }
  read(text.replace(/\/\*[^]*?\*\//g, ''), []);
  return rules;
}
function valuesOf(body) {
  const values = new Map();
  // 규칙 안에 든 규칙은 자리를 정하지 않는다(keys.css).
  for (const line of pieces(body, ';')) {
    const cut = line.indexOf(':'), name = line.slice(0, cut).trim(), value = line.slice(cut + 1).trim();
    if (cut < 0 || line.includes('{')) continue;
    if (name === 'inset') { const [top, right = top, bottom = top, left = right] = pieces(value, ' '); for (const [side, each] of Object.entries({ top, right, bottom, left })) values.set(side, each); } else values.set(name, value);
  }
  return values;
}

/** 조건이 이 화면에서 참인지. */
function holds(query, { width, height }) {
  const text = query.replace(/^@(container|media)\s*/, '').replace(/\(orientation:\s*landscape\)/g, String(width >= height)).replace(/\(orientation:\s*portrait\)/g, String(width < height))
    .replace(/\((?:prefers-reduced-motion|hover|pointer):[^)]*\)/g, 'false').replace(/\(min-(width|height):\s*(\d+)px\)/g, '($1 >= $2)').replace(/\(max-(width|height):\s*(\d+)px\)/g, '($1 <= $2)')
    .replace(/(\d+)px\s*<=\s*(width|height)/g, '$1 <= $2').replace(/\((\d+) <= (width|height) (<=?) (\d+)px\)/g, '($1 <= $2 && $2 $3 $4)').replace(/px/g, '').replace(/\band\b/g, '&&').replace(/\bor\b/g, '||');
  if (!/^(?:true|false|width|height|\d+|[<>]=?|&&|\|\||[()\s])+$/.test(text)) throw new Error('모르는 조건 ' + query);
  return Function('width', 'height', `return ${text}`)(width, height);
}

/** 요소. `parent` 를 따라 올라가며 값을 물려받는다. `values` 는 CSS 가 아니라 기기가 정하는 값이다(안전 영역). */
export const node = (parent, tag, { id, classes = [], values = {}, ...marks } = {}) => ({ parent, tag, id, classes, values, marks });

/** 선택자가 요소에 맞으면 그 무게, 맞지 않으면 -1. 모르는 상태(:hover 등)는 맞지 않은 것으로 친다. */
function weight(each, selector) {
  const steps = pieces(selector.replace(/\s*>\s*/g, ' > '), ' '), last = simple(each, steps.at(-1));
  if (last < 0) return -1;
  if (steps.length === 1) return last;
  const near = steps.at(-2) === '>', rest = steps.slice(0, near ? -2 : -1).join(' ');
  for (let up = each.parent; up; up = near ? undefined : up.parent) { const above = weight(up, rest); if (above >= 0) return above + last; }
  return -1;
}
function simple(each, text) {
  let total = 0;
  for (let left = text; left;) {
    const [whole, tag, id, name, mark, how, value, state, inside] = /^(?:(\*|[a-z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:(~?=)"?([^"\]]*)"?)?\]|::?([\w-]+)(?:\(((?:[^()]|\([^()]*\))*)\))?)/.exec(left) ?? [];
    if (!whole) throw new Error('모르는 선택자 ' + text);
    left = left.slice(whole.length);
    if (tag) { if (tag !== '*' && tag !== each.tag) return -1; total += tag === '*' ? 0 : 1; } else if (id) { if (id !== each.id) return -1; total += 10000; } else if (name) { if (!each.classes.includes(name)) return -1; total += 100; } else if (mark) {
      const own = each.marks[mark];
      if (own === undefined || (how === '=' && own !== value) || (how === '~=' && !own.split(' ').includes(value))) return -1;
      total += 100;
    } else if (state === 'root') { if (each.parent) return -1; total += 100; } else if (state === 'is' || state === 'where' || state === 'not') {
      const found = pieces(inside, ',').map(one => weight(each, one)), most = Math.max(...found);
      if (state === 'not' ? most >= 0 : most < 0) return -1;
      // :not 은 맞지 않은 선택자의 무게를 그대로 더한다.
      total += state === 'where' ? 0 : state === 'is' ? most : Math.max(...pieces(inside, ',').map(one => 10000 * (one.match(/#/g)?.length ?? 0) + 100 * (one.match(/[.[]|:(?!not|is)/g)?.length ?? 0)));
    } else return -1;
  }
  return total;
}

/** `screen` 은 화면의 너비와 높이다. */
export function openValues(rules, screen) {
  const live = rules.filter(({ given }) => given.every(query => holds(query, screen)));
  /** 요소에 적힌 값. 무게가 같으면 뒤에 적힌 것이 이긴다. */
  function written(each, name) {
    let most = -1, found;
    for (const { selectors, values } of live) {
      if (!values.has(name)) continue;
      const strength = Math.max(...selectors.map(one => weight(each, one)));
      if (strength >= 0 && strength >= most) { most = strength; found = values.get(name); }
    }
    return found;
  }
  function expand(text, each) {
    const at = text.indexOf('var(');
    if (at < 0) return text;
    let depth = 1, end = at + 4;
    for (; depth; end++) if (text[end] === '(') depth++; else if (text[end] === ')') depth--;
    const [name, ...other] = pieces(text.slice(at + 4, end - 1), ',');
    let holder = each, value;
    for (; holder && value === undefined; holder = holder.parent) { value = holder.values[name] ?? written(holder, name); if (value !== undefined) break; }
    if (value === undefined && !other.length) throw new Error('없는 값 ' + name);
    return expand(text.slice(0, at) + '(' + (value === undefined ? expand(other.join(','), each) : expand(value, holder)) + ')' + text.slice(end), each);
  }
  /** 길이를 px 로 셈한다. `whole` 은 % 의 기준이다. 정하지 않은 값과 auto 는 undefined 다. */
  function length(each, name, whole = 0) {
    const text = written(each, name);
    if (text === undefined) return;
    const plain = expand(text, each).trim();
    if (/^\(*auto\)*$/.test(plain)) return;
    const units = { px: 1, cqw: screen.width / 100, cqh: screen.height / 100, cqmin: Math.min(screen.width, screen.height) / 100, '%': whole / 100 };
    const sum = plain.replace(/(\d*\.?\d+)(px|cqw|cqh|cqmin|%)/g, (_, n, unit) => `(${n * units[unit]})`).replace(/\bcalc\b/g, '').replace(/\b(min|max)\b/g, 'Math.$1');
    if (!/^(?:Math\.(?:min|max)|clamp|[-+*/(),.\d\se])+$/.test(sum)) throw new Error('모르는 값 ' + name + ': ' + text);
    return Function('clamp', `return ${sum}`)((least, value, most) => Math.max(least, Math.min(value, most)));
  }
  /** 자리를 정한 요소의 사각형. `area` 는 % 와 네 변의 기준이다. */
  function box(each, area = { left: 0, top: 0, right: screen.width, bottom: screen.height }) {
    const across = area.right - area.left, down = area.bottom - area.top, of = (name, whole) => length(each, name, whole);
    const left = of('left', across), right = of('right', across), top = of('top', down), bottom = of('bottom', down);
    const width = Math.max(of('width', across) ?? across - (left ?? 0) - (right ?? 0), of('min-width', across) ?? 0), height = Math.max(of('height', down) ?? down - (top ?? 0) - (bottom ?? 0), of('min-height', down) ?? 0);
    const x = area.left + (left ?? across - right - width), y = area.top + (top ?? down - bottom - height);
    return { left: x, top: y, right: x + width, bottom: y + height };
  }
  return { written, length, box };
}
