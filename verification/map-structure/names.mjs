// 정본: [검증](../../WEB-ARCHITECTURE-CANON.md#구현-검사)
// 지도·게임·검사 코드에서 정한 곳도 가져온 곳도 없는 이름과, 저쪽 파일이 내보내지 않은 이름을 가져온 곳을 찾는다. 파일을 실행하지 않는다.
import { posix } from 'node:path';
import ts from 'typescript';

/** 형 검사의 오류 가운데 이름을 찾지 못한 것. */
const lost = new Set([2304, 2552, 2580, 2581, 2582, 2583, 2584, 2591, 2592, 2593, 2662, 2663, 18004]);
/** 브라우저의 창에 같은 이름이 있어, 가져오기를 빠뜨려도 오류가 나지 않는 말. 창의 것을 쓰려면 `window.` 을 붙인다. */
const ofWindow = new Set(['blur', 'close', 'closed', 'event', 'external', 'find', 'focus', 'frames', 'length', 'name', 'open', 'opener', 'origin', 'parent', 'print', 'scroll', 'status', 'stop', 'top']);
const options = { allowJs: true, checkJs: true, noEmit: true, skipLibCheck: true, strict: false, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] };

/** 값을 읽는 이름인가. 속성 이름, 정하는 이름, 내보내는 이름은 아니다. */
function reads(node) {
  const { parent } = node;
  if (ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent) || ts.isMetaProperty(parent) || ts.isMethodDeclaration(parent)) return (parent.initializer ?? parent.expression) === node;
  if (ts.isBindingElement(parent) || ts.isVariableDeclaration(parent) || ts.isParameter(parent)) return parent.initializer === node;
  return !(ts.isDeclarationStatement(parent) || ts.isImportSpecifier(parent) || ts.isExportSpecifier(parent) || ts.isImportClause(parent) || ts.isNamespaceImport(parent)
    || ts.isAccessor(parent) || ts.isFunctionExpression(parent) || ts.isClassExpression(parent) || ts.isPropertyDeclaration(parent) || ts.isLabeledStatement(parent) || ts.isBreakOrContinueStatement(parent));
}

/** 파일의 `/* global 이름, 이름 *\/` 에 적은 이름. 검사가 연 페이지 안에서 도는 함수처럼 다른 곳에서 이름을 받는 자리에 쓴다. */
const declared = text => new Set([...text.matchAll(/^\/\* global ([\w$, ]+) \*\/$/gm)].flatMap(([, names]) => names.split(/, */)));

/** `files` 에서 정한 곳이 없는 이름을 `{ file, line, name }` 으로 준다. 가져온 파일의 형은 풀지 않아 형 검사보다 빠르다.
 * `node` 는 Node.js 의 이름(process 등)도 있는 파일인지이고, `read` 는 파일의 본문을 준다. */
export function lostNames(files, { node = false, read = ts.sys.readFile } = {}) {
  const settings = { ...options, types: node ? ['node'] : [] }, host = ts.createCompilerHost(settings, true), own = new Set(files), { getSourceFile } = host;
  host.getSourceFile = (name, ...rest) => own.has(name) ? ts.createSourceFile(name, read(name), ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS) : getSourceFile(name, ...rest);
  host.resolveModuleNameLiterals = names => names.map(() => ({ resolvedModule: undefined }));
  const program = ts.createProgram(files, settings, host), checker = program.getTypeChecker(), found = [];
  for (const file of files) {
    const source = program.getSourceFile(file), known = declared(source.text), at = new Set();
    for (const { code, start } of program.getSemanticDiagnostics(source)) if (lost.has(code)) at.add(start);
    (function visit(each) {
      if (ts.isIdentifier(each)) {
        const start = each.getStart(source);
        const missing = at.has(start) || ofWindow.has(each.text) && reads(each) && checker.resolveName(each.text, each, ts.SymbolFlags.Value, false)?.declarations?.every(({ parent }) => program.isSourceFileDefaultLibrary(parent.getSourceFile()));
        if (missing && !known.has(each.text)) found.push({ file, line: source.getLineAndCharacterOfPosition(start).line + 1, name: each.text });
      }
      ts.forEachChild(each, visit);
    })(source);
  }
  return found;
}

/** 내보내지 않은 이름을 가져온 곳을 `{ file, line, name, from }` 으로 준다. 저장소 밖에서 다시 내보내는 것(`export * from 'three'`)이 섞인 파일은 묻지 않는다. */
export function lostImports(files, { read = ts.sys.readFile } = {}) {
  const sources = new Map(), offers = new Map();
  const sourceOf = file => { if (!sources.has(file)) { const text = read(file); sources.set(file, text === undefined ? undefined : ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS)); } return sources.get(file); };
  const target = (file, literal) => literal && ts.isStringLiteralLike(literal) && /^\.{1,2}\/.*\.m?js$/.test(literal.text) ? posix.join(posix.dirname(file), literal.text) : undefined;
  /** 파일이 내보내는 이름. 다 알 수 없으면 undefined. */
  function offered(file) {
    if (offers.has(file)) return offers.get(file);
    offers.set(file, new Set());
    const source = sourceOf(file);
    let names = source && new Set();
    const add = name => { if (ts.isIdentifier(name)) names.add(name.text); else for (const { name: inner } of name.elements) if (inner) add(inner); };
    for (const row of source?.statements ?? []) {
      if (!names) break;
      if (ts.isExportAssignment(row)) names.add('default');
      else if (ts.isExportDeclaration(row)) {
        if (row.exportClause) for (const { name } of ts.isNamespaceExport(row.exportClause) ? [row.exportClause] : row.exportClause.elements) names.add(name.text);
        else { const more = target(file, row.moduleSpecifier), all = more && offered(more); names = all && names.union(all); }
      } else if (row.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)) {
        if (row.modifiers.some(({ kind }) => kind === ts.SyntaxKind.DefaultKeyword)) names.add('default');
        else if (ts.isVariableStatement(row)) row.declarationList.declarations.forEach(({ name }) => add(name));
        else add(row.name);
      }
    }
    offers.set(file, names);
    return names;
  }
  const found = [];
  for (const file of files) {
    const source = sourceOf(file);
    const ask = (from, names) => {
      const have = from && names.length && offered(from);
      if (have) for (const node of names) if (!have.has(node.text)) found.push({ file, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, name: node.text, from });
    };
    (function visit(node) {
      if (ts.isImportDeclaration(node) && node.importClause?.namedBindings?.elements) ask(target(file, node.moduleSpecifier), node.importClause.namedBindings.elements.map(({ name, propertyName }) => propertyName ?? name));
      if (ts.isExportDeclaration(node) && node.exportClause?.elements) ask(target(file, node.moduleSpecifier), node.exportClause.elements.map(({ name, propertyName }) => propertyName ?? name));
      // const { 이름 } = await import('./파일.js')
      const call = ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer && ts.isAwaitExpression(node.initializer) && node.initializer.expression;
      if (call && ts.isCallExpression(call) && call.expression.kind === ts.SyntaxKind.ImportKeyword) ask(target(file, call.arguments[0]), node.name.elements.filter(({ dotDotDotToken }) => !dotDotDotToken).map(({ name, propertyName }) => propertyName ?? name).filter(ts.isIdentifier));
      ts.forEachChild(node, visit);
    })(source);
  }
  return found;
}
