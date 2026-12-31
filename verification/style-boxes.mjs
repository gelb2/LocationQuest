// 정본: [카메라와 화면](../design/BATTLE-CANON.md#카메라와-화면)
// 브라우저 없이 스타일 파일을 읽어 한 요소에 걸리는 값과 놓이는 사각형을 셈한다. 배치 시험이 쓴다.
import { readFileSync } from 'node:fs';

/** 스타일 글을 `{ when, selector, declarations }` 의 차례로 편다. `when` 은 둘러싼 @container·@media 조건이다. */
export function readRules(paths) {
  const rules = [];
  const walk = (text, when, parent) => {
    let at = 0, own = '';
    while (at < text.length) {
      const open = text.indexOf('{', at), end = text.indexOf(';', at);
      if (open < 0 || (end >= 0 && end < open)) {
        const stop = end < 0 ? text.length : end + 1;
        own += text.slice(at, stop); at = stop;
        continue;
      }
      let deep = 1, close = open + 1;
      while (deep) { if (text[close] === '{') deep++; else if (text[close] === '}') deep--; close++; }
      const head = text.slice(at, open).trim(), inside = text.slice(open + 1, close - 1);
      if (/^@(container|media)/.test(head)) walk(inside, [...when, head], parent);
      else if (!head.startsWith('@')) walk(inside, when, parent ? split(head, ',').map(each => parent + ' ' + each).join(', ') : head);
      at = close;
    }
    const declarations = split(own, ';').map(each => each.match(/^([\w-]+)\s*:\s*([\s\S]+)$/)).filter(Boolean).map(([, name, value]) => [name, value.replace(/\s+/g, ' ').replace(/ ?!important$/, '')]);
    if (parent && declarations.length) rules.push({ when, selector: parent, declarations, ways: split(parent, ',').map(way) });
  };
  for (const path of paths) walk(readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), [], '');
  return rules;
}

/** 홑 선택자 하나와, 마지막 마디에 적힌 이름이나 class. 다른 요소의 규칙을 바로 거른다. */
function way(text) {
  const [, id, first] = split(text, ' ').at(-1).match(/^>?[\w-]*(?:#([\w-]+))?(?:\.([\w-]+))?/);
  return { text, id, first };
}

/** 괄호 밖의 `mark` 에서 나눈다. */
function split(text, mark) {
  const parts = [''];
  let deep = 0;
  for (const letter of text) {
    if ('([{'.includes(letter)) deep++; else if (')]}'.includes(letter)) deep--;
    if (letter === mark && !deep) parts.push(''); else parts[parts.length - 1] += letter;
  }
  return parts.map(part => part.trim()).filter(Boolean);
}

/** 화면의 한 요소. `attrs` 의 이름은 `data-` 까지 적는다. */
export const box = (name, attrs = {}, parent) => {
  const [, tag, id, classes] = name.match(/^([\w-]*)(?:#([\w-]+))?((?:\.[\w-]+)*)$/);
  return { tag: tag || 'div', id, classes: classes.split('.').filter(Boolean), attrs, parent };
};

/** 요소가 홑 선택자에 맞으면 무게를, 맞지 않으면 undefined 를 준다. 가상 요소는 `part` 로 물을 때만 맞는다. */
function weigh(element, simple, part) {
  const weight = [0, 0, 0];
  let rest = simple, asked;
  const add = more => more.forEach((n, i) => { weight[i] += n; });
  while (rest) {
    let found;
    if ((found = rest.match(/^::(\w+)/))) asked = found[1];
    else if ((found = rest.match(/^#([\w-]+)/))) { if (element.id !== found[1]) return; weight[0]++; }
    else if ((found = rest.match(/^\.([\w-]+)/))) { if (!element.classes.includes(found[1])) return; weight[1]++; }
    else if ((found = rest.match(/^\[([\w-]+)(?:(~?)="?([^\]"]*)"?)?\]/))) {
      const [, name, word, value] = found, held = element.attrs[name];
      if (held === undefined || (value !== undefined && !(word ? held.split(' ').includes(value) : held === value))) return;
      weight[1]++;
    } else if (rest[0] === ':') {
      const [, name] = rest.match(/^:([\w-]+)/);
      let inside = '', size = name.length + 1;
      if (rest[size] === '(') { let deep = 0; do { const letter = rest[size++]; if (letter === '(') deep++; else if (letter === ')') deep--; inside += letter; } while (deep); inside = inside.slice(1, -1); }
      found = [rest.slice(0, size)];
      if (name === 'lang') { if (langOf(element) !== inside) return; weight[1]++; }
      else if (['is', 'where', 'not'].includes(name)) {
        const each = split(inside, ',').map(one => [weightOf(one), matches(element, one)]), hit = each.filter(([, on]) => on);
        if (name === 'not' ? hit.length : !hit.length) return;
        if (name !== 'where') add(each.map(([own]) => own).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).at(-1));
      } else return; // :hover, :active, :has, :nth-child 처럼 가만히 둔 화면에 걸리지 않는 것
    } else if ((found = rest.match(/^(\*|[\w-]+)/))) { if (found[1] !== '*') { if (element.tag !== found[1]) return; weight[2]++; } }
    else throw new Error('읽지 못한 선택자: ' + simple);
    rest = rest.slice(found[0].length);
  }
  if (asked !== part) return;
  if (part) weight[2]++;
  return weight;
}
const langOf = element => { for (let up = element; up; up = up.parent) if (up.attrs.lang) return up.attrs.lang; };
/** 맞는지와 상관없이 선택자의 무게를 어림한다. :is 와 :not 은 괄호 안의 가장 무거운 것을 센다. */
const weightOf = selector => { const flat = selector.replace(/::?[\w-]+\(|\)|::\w+/g, ' '); return [flat.match(/#[\w-]+/g)?.length ?? 0, flat.match(/\.[\w-]+|\[[^\]]+\]/g)?.length ?? 0, flat.match(/(^|[\s>])[a-z][\w-]*/g)?.length ?? 0]; };

/** 요소가 선택자에 맞으면 무게를 준다. */
function matches(element, selector, part) {
  const steps = split(selector.replace(/\s*>\s*/g, ' >'), ' ');
  if (steps.some(step => step === '+' || step === '~')) return; // 요소에는 위아래만 있고 옆이 없다
  const from = (node, i, own) => {
    const direct = steps[i][0] === '>', weight = weigh(node, direct ? steps[i].slice(1) : steps[i], own);
    if (!weight) return;
    if (!i) return weight;
    for (let up = node.parent; up; up = up.parent) {
      const above = from(up, i - 1);
      if (above) return above.map((n, k) => n + weight[k]);
      if (direct) return;
    }
  };
  return from(element, steps.length - 1, part);
}

/** 묶어 적은 값을 낱낱의 값으로 편다. */
function spread([name, value]) {
  if (name === 'font') { const [, size, line] = value.match(/([\w.]+px|clamp\(.*?\)|inherit)(?:\/([\d.]+(?:px)?))?/); return [[name, value], ['font-size', size], ['line-height', line ?? size]]; }
  if (name !== 'inset' && name !== 'margin') return [[name, value]];
  const four = split(value, ' ').map(each => each === '0' ? '0px' : each), before = name === 'inset' ? '' : 'margin-';
  return ['top', 'right', 'bottom', 'left'].map((side, i) => [before + side, four[i] ?? four[i - 2] ?? four[0]]);
}

/** `size` 는 화면의 [너비, 높이] 다. */
export function styles(rules, [width, height]) {
  const holds = head => {
    const asked = head.replace(/^@(container|media)\s*/, '').replace(/prefers-reduced-motion: ?reduce/g, 'false').replace(/prefers-reduced-motion: ?no-preference/g, 'true').replace(/hover: ?hover/g, 'true')
      .replace(/orientation: ?(\w+)/g, (_, way) => String(way === (width > height ? 'landscape' : 'portrait')))
      .replace(/(min|max)-(width|height): ?([\d.]+)px/g, (_, end, side, n) => `${side} ${end === 'min' ? '>=' : '<='} ${n}`)
      .replace(/([\d.]+)px (<=?) (width|height) (<=?) ([\d.]+)px/g, '$1 $2 $3 && $3 $4 $5').replace(/px/g, '').replace(/\band\b/g, '&&').replace(/\bor\b/g, '||');
    if (!/^(?:[\d.<>=&|()\s]|width|height|true|false)+$/.test(asked)) throw new Error('읽지 못한 조건: ' + head);
    return Function('width', 'height', `return ${asked}`)(width, height);
  };
  const live = rules.filter(({ when }) => when.every(holds));
  const kept = new Map();
  /** 요소에 걸리는 값. 같은 무게면 뒤에 적은 것이 이긴다. */
  function values(element, part) {
    const key = part ?? '';
    if (!kept.has(element)) kept.set(element, {});
    return kept.get(element)[key] ??= (() => {
      const won = {}, heavy = {};
      for (const { ways, declarations } of live) for (const { text, id, first } of ways) {
        if (id && id !== element.id || first && !element.classes.includes(first)) continue;
        const weight = matches(element, text, part);
        if (!weight) continue;
        const total = weight[0] * 1e4 + weight[1] * 100 + weight[2];
        for (const [name, value] of declarations.flatMap(spread)) if (total >= (heavy[name] ?? 0)) { heavy[name] = total; won[name] = value; }
      }
      return { ...won, ...element.style };
    })();
  }
  /** 사용자 정의 값은 적힌 요소의 자리에서 풀고 아래로 물려준다. */
  function custom(element, name) {
    for (let up = element; up; up = up.parent) { const value = values(up)[name]; if (value !== undefined) return fill(up, value); }
  }
  function fill(element, value) {
    for (let at; (at = value.indexOf('var(')) >= 0;) {
      let deep = 0, end = at + 3;
      do { if (value[end] === '(') deep++; else if (value[end] === ')') deep--; end++; } while (deep);
      const [name, ...spare] = split(value.slice(at + 4, end - 1), ',');
      const got = custom(element, name) ?? (spare.length ? fill(element, spare.join(', ')) : undefined);
      if (got === undefined) throw new Error('정하지 않은 값: ' + name);
      value = value.slice(0, at) + `(${got})` + value.slice(end);
    }
    return value;
  }
  /** 물려받은 것까지 따진 글자 크기. */
  function size(element) {
    for (let up = element; up; up = up.parent) { const got = values(up)['font-size']; if (got && got !== 'inherit') return length(up, got, 0, up); }
  }
  /** 길이 하나를 px 로 푼다. `whole` 은 100% 의 길이다. 글자 크기 자체의 em 은 부모(`sized`)의 글자에서 잰다. */
  function length(element, value, whole = 0, sized) {
    const units = { px: 1, em: /[\d.]em\b/.test(value) ? size(sized ? sized.parent : element) : 0, cqw: width / 100, cqh: height / 100, cqmin: Math.min(width, height) / 100, '%': whole / 100 };
    const sum = fill(element, String(value)).replace(/(-?[\d.]+)(px|em|cqw|cqh|cqmin|%)/g, (_, n, unit) => `(${n * units[unit]})`)
      .replace(/\b(min|max|clamp)\(/g, '$1(').replace(/\bcalc\(/g, '(');
    if (!/^(?:[\d.,+\-*/()\se]|min|max|clamp)+$/.test(sum)) throw new Error('읽지 못한 길이: ' + value);
    return Function('min', 'max', 'clamp', `return ${sum}`)(Math.min, Math.max, (low, n, high) => Math.max(low, Math.min(n, high)));
  }
  /** 고정·절대 배치의 사각형. 가로로 나란히 놓는 상대 배치의 시작점은 flowX로 받는다. `room` 은 자리를 재는 사각형, `own` 은 글로 정해지는 [너비, 높이] 다. */
  function place(element, { room = { x: 0, y: 0, r: width, b: height }, own = [], part, flowX } = {}) {
    const got = values(element, part), w = room.r - room.x, h = room.b - room.y;
    const asked = (name, whole) => { const value = got[name] && fill(element, got[name]); return !value || /^\(*auto\)*$/.test(value) ? undefined : length(element, value, whole); };
    const left = asked('left', w), right = asked('right', w), top = asked('top', h), bottom = asked('bottom', h);
    const wide = Math.max(asked('width', w) ?? own[0] ?? w - left - right, asked('min-width', w) ?? 0), tall = Math.max(asked('height', h) ?? own[1] ?? h - top - bottom, asked('min-height', h) ?? 0);
    const inline = got.position === 'relative' && Number.isFinite(flowX);
    let x = inline ? flowX + (left ?? -(right ?? 0)) : left !== undefined ? room.x + left : room.r - right - wide;
    let y = top !== undefined ? room.y + top : room.b - bottom - tall;
    x += asked('margin-left', w) ?? 0; y += asked('margin-top', w) ?? 0;
    const [, moveX, moveY] = got.transform?.match(/^translate\((-?\d+)%, (-?\d+)%\)$/) ?? got.transform?.match(/^translateX\((-?\d+)%\)()$/) ?? got.transform?.match(/^translateY\(()(-?\d+)%\)$/) ?? [];
    x += wide * (moveX ?? 0) / 100; y += tall * (moveY || 0) / 100;
    return { x, y, r: x + wide, b: y + tall };
  }
  return { values, fill, length, place, size };
}

/** 두 사각형이 겹친 너비와 높이. 떨어져 있으면 음수다. */
export const overlap = (a, b) => [Math.min(a.r, b.r) - Math.max(a.x, b.x), Math.min(a.b, b.b) - Math.max(a.y, b.y)];
