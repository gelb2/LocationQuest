// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 조건표 밖에 적은 거리와 화소, 컬링을 끈 것과 같은 경계를 찾는다.
import ts from 'typescript';
import { bare, lineOf, numberOf, walk } from './graph.mjs';

const table = 'game-map/src/shared/draw-rules.js', { SyntaxKind: Kind } = ts, map = 'game-map/src/world-real/', battle = 'game-map/src/battle/';
/** 조건표로 옮겨야 하는 옛 이름과 옮긴 자리. 이 이름이 코드에 남아 있으면 표를 고쳐도 화면이 따라오지 않는다. */
export const moved = [
  [map + 'lod.js', 'unitLevel', 'stageOf(rules.enemy, …)'], [map + 'lod.js', 'lodSeconds', 'fadeSeconds'], [map + 'lod.js', 'nearLevel', 'nearer(…)'],
  [map + 'detail-range/names.js', 'detailReach', '종류마다 rules.<종류>.end'], [map + 'draw-reach.js', 'drawReach', 'rules.reach.fine 과 rules.reach.far'], [map + 'draw-reach.js', 'longest', 'rules.reach.longest'],
  [map + 'tile-stream.js', 'tileReach', 'rules.reach 의 open, openAbove, keep, draw'], [map + 'roof-props.js', 'ranges', 'rules.roofRoom, rules.roofPiece, rules.roofFan 의 end'],
  [map + 'far-boxes.js', 'leaveOut', 'rules.reach.open'], [map + 'part-spans.js', 'spanPixels', 'rules.reach.narrow'], [map + 'part-spans.js', 'desk', 'rules.reach.narrow'],
  [map + 'tile-sight.js', 'nearDetail', 'rules.trim.end'], [map + 'traffic.js', 'plainCar', 'rules.movingCar.lod'], [map + 'bus-stops.js', 'nearRange', 'rules.busStop.lod'],
  [map + 'facade-props.js', 'propKinds', 'rules.wallFrame 등 벽에 붙은 여섯 종류의 end'], [map + 'ground-cover.js', 'closeRadius', 'rules.grass.lod'], [map + 'ground-cover.js', 'radius', 'rules.grass.end'],
  [map + 'vegetation.js', 'reach', 'rules.tree.impostor'], [map + 'lotte-tower.js', 'facadeReach', 'rules.landmark.end'], [battle + 'ruin-walls.js', 'simpleAt', 'rules.ruin'], [battle + 'ruin-walls.js', 'fullAt', 'rules.ruin'],
];
const compares = new Set([Kind.LessThanToken, Kind.LessThanEqualsToken, Kind.GreaterThanToken, Kind.GreaterThanEqualsToken]);
const looker = /^(?:eye|camera|cam|viewer|ex|ez|ey)$|^(?:eye|camera)[A-Z]/, measures = new Set(['distanceTo', 'distanceToSquared', 'hypot']);
const meshes = /^(?:Mesh|InstancedMesh|BatchedMesh|SkinnedMesh|Points|Line|LineSegments|LineLoop|Sprite)$/, chosen = new Set(['visible', 'count', 'instanceCount', 'instanceMatrix']);
/** 지도의 끝보다 큰 반지름(m). 서울 지도의 대각선 절반보다 크면 어디를 보아도 화면에 든다. */
export const boundless = 40_000;
/** 이보다 작은 값(m)은 다시 고를 때를 정하는 걸음이다. */
const least = 20;

const has = (node, test) => { let found = false; walk(node, each => { found ||= test(each); }); return found; };
const looks = node => has(node, each => ts.isIdentifier(each) && looker.test(each.text));
const typeName = node => ts.isNewExpression(node) ? node.expression.name?.text ?? node.expression.text : undefined;
const assigned = node => ts.isBinaryExpression(node) && node.operatorToken.kind === Kind.EqualsToken && ts.isPropertyAccessExpression(node.left) ? node.left.name.text : undefined;

function valuesOf(code) {
  const values = new Map();
  for (const { file, source } of code.values()) for (const statement of source.statements) if (ts.isVariableStatement(statement)) for (const { name, initializer } of statement.declarationList.declarations) {
    const value = initializer && ts.isIdentifier(name) ? numberOf(initializer) : undefined;
    if (value !== undefined) values.set(file + ' ' + name.text, value);
  }
  return values;
}

const pairs = node => { node = bare(node); return ts.isArrayLiteralExpression(node) && node.elements.length === 2 && node.elements.every(part => !ts.isArrayLiteralExpression(part) && !ts.isSpreadElement(part)) ? [node] : ts.isArrayLiteralExpression(node) ? node.elements.flatMap(pairs) : []; };
const naming = (name, text) => ts.isIdentifier(name) ? name.text === text : has(name, part => ts.isIdentifier(part) && part.text === text);
/** 이 파일에서 `range` 라는 인자를 받는 함수의 이름과 그 인자의 차례. */
function takersOf(source) {
  const takers = new Map();
  walk(source, node => {
    const made = ts.isFunctionDeclaration(node) ? node : ts.isVariableDeclaration(node) && node.initializer && ts.isFunctionLike(node.initializer) ? node.initializer : undefined;
    const at = made?.parameters.findIndex(({ name }) => ts.isIdentifier(name) && name.text === 'range') ?? -1;
    if (at >= 0 && node.name && ts.isIdentifier(node.name)) takers.set(node.name.text, at);
  });
  return takers;
}
/** `range` 라는 이름이 받는 [처음, 끝]. 바로 적은 것, 되풀이로 도는 것, 같은 파일의 함수에 넘기는 것을 본다. */
function rangesOf(node, takers) {
  if (ts.isPropertyAssignment(node) && node.name.text === 'range') return pairs(node.initializer);
  if (assigned(node) === 'range') return pairs(node.right);
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'range' && node.initializer) return pairs(node.initializer);
  if (ts.isForOfStatement(node) && ts.isVariableDeclarationList(node.initializer) && naming(node.initializer.declarations[0].name, 'range')) return pairs(node.expression);
  const given = ts.isCallExpression(node) && ts.isIdentifier(node.expression) ? node.arguments[takers.get(node.expression.text)] : undefined;
  return given ? pairs(given) : [];
}

/** 카메라에서 잰 거리로 그릴 것을 고르면서 숫자와 견주는 자리. 앞에 본 자리에서 얼마나 움직였는지 재는 것은 세지 않는다. */
function chosenByNumber({ source }, constant, put) {
  if (!has(source, node => meshes.test(typeName(node) ?? ''))) {
    // 메시를 만들지 않아도 묶음에 채울 것을 고르는 파일이 있다.
    if (!has(source, node => ts.isPropertyAccessExpression(node) && node.name.text === 'instanceMatrix')) return;
  }
  const away = new Set(), before = new Set();
  walk(source, node => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression) && ['copy', 'set'].includes(node.expression.name.text) && node.arguments.some(looks)) before.add(node.expression.expression.text);
  });
  const measured = node => has(node, each => ts.isCallExpression(each) && ts.isPropertyAccessExpression(each.expression) && measures.has(each.expression.name.text) && looks(each) || ts.isIdentifier(each) && away.has(each.text));
  const steps = node => has(node, each => ts.isIdentifier(each) && before.has(each.text) && !looker.test(each.text));
  walk(source, node => { if (ts.isVariableDeclaration(node) && node.initializer && ts.isIdentifier(node.name) && !ts.isFunctionLike(bare(node.initializer)) && measured(node.initializer) && !steps(node.initializer)) away.add(node.name.text); });
  walk(source, node => {
    if (!ts.isBinaryExpression(node) || !compares.has(node.operatorToken.kind)) return;
    for (const [side, other] of [[node.left, node.right], [node.right, node.left]]) {
      const value = constant(side);
      if (!(Math.abs(value) >= least) || !measured(other) || steps(other)) continue;
      let home = node;
      while (home.parent && !ts.isFunctionLike(home)) home = home.parent;
      if (has(home, each => chosen.has(assigned(each) ?? '') || ts.isPropertyAccessExpression(each) && each.name.text === 'instanceMatrix')) put(node, `카메라에서 잰 거리를 숫자 ${value}와 견줘 그릴 것을 고릅니다`);
    }
  });
}

/** `{ file, line, why }` 의 목록. */
export function straysOf(code) {
  const values = valuesOf(code), found = [];
  for (const each of code.values()) {
    const { file, source, imports } = each;
    if (file === table) continue;
    const put = (node, why) => found.push({ file, line: lineOf(source, node), why });
    const constant = node => { node = bare(node); if (!ts.isIdentifier(node) || node.text === 'Infinity') return numberOf(node); const from = imports.get(node.text); return from ? values.get(from.file + ' ' + from.name) : values.get(file + ' ' + node.text); };
    chosenByNumber(each, constant, put);
    const old = moved.filter(([at]) => at === file), takers = takersOf(source);
    walk(source, node => {
      if ((ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node)) && node.name && ts.isIdentifier(node.name)) for (const [, name, to] of old) if (node.name.text === name && has(node, part => ts.isNumericLiteral(part) && !['0', '1', '2'].includes(part.text) || name === 'spanPixels' && ts.isNumericLiteral(part))) put(node, `조건표 밖의 값 ${name} 입니다. ${to} 로 읽습니다`);
      for (const pair of rangesOf(node, takers)) if (pair.elements.some(part => constant(part) > 0)) put(pair, `그리는 거리를 숫자로 적었습니다: ${pair.getText(source)}`);
      const radius = typeName(node) === 'Sphere' ? node.arguments?.[1] : assigned(node) === 'radius' ? node.right : undefined, wide = radius ? constant(radius) : undefined;
      if (wide > boundless) put(node, `경계의 반지름이 ${wide}입니다. 어디를 보아도 화면에 들어 컬링을 끈 것과 같습니다`);
    });
  }
  return found;
}
