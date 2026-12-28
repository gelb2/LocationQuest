// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 장면에 놓이는 종류마다 네 조건이 표에 있고 코드가 그 값을 읽는지 본다. 하나라도 빠지면 빠진 것의 목록을 준다.
import ts from 'typescript';
import { drawRules } from '../../game-map/src/shared/draw-rules.js';
import { repository, scan } from './frustum-ban.mjs';
import { lineOf, sceneCode, walk } from './graph.mjs';
import { kinds as sceneKinds } from './scene.mjs';
import { sitesOf } from './sites.mjs';
import { straysOf } from './strays.mjs';
import { usesOf } from './uses.mjs';

const slotNames = { lod: 'LOD', impostor: '임포스터', end: '끝' }, table = 'game-map/src/shared/draw-rules.js';
const tables = () => [[true, true], [true, false], [false, true], [false, false]].map(([battle, touch]) => drawRules({ battle, touch }));

/** 메시를 만들거나 이름을 붙이는 파일에 적힌 글자, 부르는 함수의 이름, 가장 나중에 그리는 파일. */
function wordsOf(code) {
  const texts = [], calls = new Set(), last = new Set();
  for (const { file, source } of code.values()) {
    const found = [];
    let art = false;
    walk(source, node => {
      if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) found.push({ text: node.text, at: file + ':' + lineOf(source, node) });
      if (ts.isImportDeclaration(node) && node.moduleSpecifier.text === 'three' || ts.isPropertyAccessExpression(node) && node.name.text === 'isMesh') art = true;
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) calls.add(node.expression.text);
      const order = ts.isBinaryExpression(node) && ts.isPropertyAccessExpression(node.left) && node.left.name.text === 'renderOrder' ? node.right : ts.isPropertyAssignment(node) && node.name.text === 'renderOrder' ? node.initializer : undefined;
      if (order && ts.isNumericLiteral(order) && Number(order.text) > 0) last.add(file);
    });
    if (art) texts.push(...found);
  }
  return { texts, calls, last };
}

/** 칸이 뜻하는 자리. LOD가 여럿이면 다른 칸과 같을 수 없다. */
const edgeOf = (rule, slot) => { const value = rule?.[slot]; if (slot !== 'lod' || !value) return JSON.stringify(value) ?? slot; const { m, px, size } = value, list = m ?? px; return list?.length === 1 ? JSON.stringify({ ...m ? { m: m[0] } : { px: px[0] }, ...size && { size } }) : slot; };

/** 어느 거리에서나 답이 같은 칸(처음부터 0m, 또는 끝이 없음)은 읽어서 고를 것이 없다. 0m가 지켜지는지는 장면 검사가 본다: 모형을 한 번이라도 그리면 에러다. */
const settled = value => value && [value.m ?? value.px].flat().every(at => at === 0 || at === Infinity);

function kindLacks(kind, { kinds, views, words: { texts, calls, last }, uses: { reads, touched, covering }, sites }) {
  const { names, stands = [], with: shared, hides = [], fades, behind, cards = [] } = kinds[kind], lacks = [], lack = (slot, why) => lacks.push({ kind, label: views[0][kind]?.label, slot, why });
  if (!views[0][kind]) { lack('표', '조건표에 줄이 없습니다'); return lacks; }
  for (const [slot, name] of Object.entries(slotNames)) {
    if (views.some(rules => !rules[kind][slot])) lack(name, '표의 값이 비었습니다');
    // 두 칸의 자리가 네 화면에서 모두 같으면(모형에서 바로 임포스터로 가는 종류) 어느 쪽을 읽어도 같은 값이다.
    const same = Object.keys(slotNames).filter(other => views.every(rules => edgeOf(rules[kind], other) === edgeOf(rules[kind], slot)));
    if (!views.every(rules => settled(rules[kind][slot])) && !same.some(other => reads.get(kind)[other].size)) lack(name, '값을 읽는 코드가 없습니다');
  }
  // 카메라를 보는 판은 같은 메시가 임포스터의 모양이다. 정말 판이고 그림을 한 번만 읽는지는 장면 검사가 셰이더를 돌려 본다.
  const stand = [`Impostor ${shared ?? kind}`, ...shared ? kinds[shared].stands ?? [] : stands, ...cards];
  if (!texts.some(({ text }) => stand.some(start => text.startsWith(start)) || text.startsWith('Impostor ') && text.split(' ').includes(shared ?? kind))) lack('임포스터', `'${stand[0]}'으로 시작하는 메시가 없습니다`);
  if (fades ? !calls.has(fades) : behind ? !last.has(behind) : ![...hides, ...touched.get(kind)].some(file => covering.has(file)))
    lack('오클루전', fades ? '가린 건물을 옅게 하지 않습니다' : behind ? '불투명한 것 뒤에 그리지 않습니다(renderOrder)' : '이 종류를 고르는 파일이 coveredByBuildings 를 부르지 않습니다');
  if (!lacks.length) return lacks;
  const places = [...new Set([...sites.filter(each => each.kind === kind).map(({ at }) => at), ...texts.filter(({ text }) => names.some(start => text.startsWith(start.trimEnd()) || text.length > 6 && start.startsWith(text))).map(({ at }) => at)])];
  return lacks.map(each => ({ ...each, places }));
}

/** 빠진 것의 목록. `kind` 가 있는 줄은 종류의 것, 없는 줄은 자리(`at`)의 것이다. */
export function missing({ root = repository, code = sceneCode(root), kinds = sceneKinds, views = tables(), bans = scan(root) } = {}) {
  const found = [], names = Object.keys(kinds), { sites, strange } = sitesOf(code), uses = usesOf(code, names), words = wordsOf(code);
  for (const kind of Object.keys(views[0])) if (kind !== 'reach' && !kinds[kind]) found.push({ kind, label: views[0][kind].label, slot: '장면', why: 'verification/draw-rules/scene.mjs 에 메시의 이름이 없습니다' });
  for (const kind of names) found.push(...kindLacks(kind, { kinds, views, words, uses, sites }));
  for (const at of uses.unknown) found.push({ slot: '종류', at, why: '종류를 글자로 적지 않아 어느 값을 읽는지 알 수 없습니다. rules.wall 이나 { wall: rules.wall, roof: rules.roof }[kind] 처럼 적습니다' });
  for (const { at, what } of strange) found.push({ slot: '종류', at, why: `${what}: 어느 종류인지 알 수 없습니다. 이름을 붙이고 ${table} 과 verification/draw-rules/scene.mjs 에 줄을 만듭니다` });
  for (const { file, line, why } of straysOf(code)) found.push({ slot: '표 밖의 값', at: file + ':' + line, why });
  for (const { file, line, why } of bans) found.push({ slot: '화면 밖 컬링', at: file + ':' + line, why });
  return found;
}

/** 한 줄에 하나씩 적는다. 종류의 것은 종류마다 한 줄로 모은다. `only` 를 주면 그 글자가 든 줄만 적는다. */
export function told(found, only = []) {
  const rows = [], byKind = Map.groupBy(found.filter(({ kind }) => kind), ({ kind }) => kind);
  for (const [kind, each] of byKind) {
    const places = each[0].places ?? [], slots = Map.groupBy(each, ({ slot }) => slot);
    rows.push(`[${kind}] ${each[0].label ?? ''} 빠짐: ${[...slots].map(([slot, why]) => `${slot}(${why.map(({ why }) => why).join(', ')})`).join(' · ')} | ${places.slice(0, 3).join(', ') || '자리 없음'}${places.length > 3 ? ` 외 ${places.length - 3}곳` : ''}`);
  }
  for (const { slot, at, why } of found.filter(({ kind }) => !kind)) rows.push(`[${slot}] ${at} ${why ?? ''}`.trimEnd());
  return rows.filter(row => !only.length || only.some(text => row.includes(text))).join('\n');
}
