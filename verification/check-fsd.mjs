import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

const root = resolve('src');
const paths = readdirSync(root, { recursive: true }).filter(path => /\.(?:tsx?|mjs)$/.test(path));
const files = new Set(paths.map(path => join(root, path)));
const order = ['shared', 'entities', 'features', 'app'];
const edges = new Map();
const client = [];
const errors = [];
const forbiddenClient = new Set(['pg', 'server-only', 'next/headers']);

function reference(path, specifier) {
  if (!specifier.startsWith('.') && !specifier.startsWith('@/')) return '';
  const stem = specifier.startsWith('@/') ? join(root, specifier.slice(2)) : resolve(dirname(path), specifier);
  return [stem, stem + '.ts', stem + '.tsx', join(stem, 'index.ts'), join(stem, 'index.tsx')]
    .find(candidate => files.has(candidate));
}

for (const file of files) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const outgoing = [];
  edges.set(file, outgoing);
  if (source.statements.some(statement => ts.isExpressionStatement(statement) &&
      ts.isStringLiteral(statement.expression) && statement.expression.text === 'use client')) client.push(file);

  function visit(node) {
    let argument;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) argument = node.moduleSpecifier;
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      argument = node.arguments[0];
      if (!argument || !ts.isStringLiteral(argument)) errors.push(relative(root, file) + ' has an untracked import');
    }
    // A data file beside the module (a .json in the same folder) is not a module of any layer.
    const data = argument && ts.isStringLiteral(argument) && /^\.\/[^/]+\.json$/u.test(argument.text) && existsSync(resolve(dirname(file), argument.text));
    // The map's own lists under game-map/geodata (a city's regions) are data the site reads at build, not a module of any layer.
    // So is the public account setting the privacy page and the player both read.
    const outside = argument && ts.isStringLiteral(argument) && /\.json$/u.test(argument.text) && argument.text.startsWith('.') ? resolve(dirname(file), argument.text) : '';
    const mapData = (outside.startsWith(resolve('game-map/geodata') + sep) || outside === resolve('game-mode/src/ui/youtube-account.json')) && existsSync(outside);
    if (argument && ts.isStringLiteral(argument) && !argument.text.endsWith('.css') && !data && !mapData) {
      const dependency = reference(file, argument.text);
      if (dependency === undefined) errors.push(relative(root, file) + ' cannot resolve ' + argument.text);
      outgoing.push({ dependency, specifier: argument.text });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

const visited = new Set();
const active = new Set();
function visitNode(file) {
  if (active.has(file)) {
    errors.push('Cycle at ' + relative(root, file));
    return;
  }
  if (visited.has(file)) return;
  active.add(file);
  // The proxy at src/proxy.ts is an entry beside app and may use what app may use.
  const [layer, slice] = relative(root, file) === 'proxy.ts' ? ['app'] : relative(root, file).split(sep);
  for (const { dependency } of edges.get(file)) {
    if (!dependency) continue;
    const [target, targetSlice] = relative(root, dependency).split(sep);
    const targetOrder = order.indexOf(target);
    if (targetOrder < 0 || targetOrder > order.indexOf(layer) ||
        (target === layer && ['features', 'entities'].includes(layer) && slice !== targetSlice)) {
      errors.push(relative(root, file) + ' may not import ' + relative(root, dependency));
    }
    visitNode(dependency);
  }
  active.delete(file);
  visited.add(file);
}

const checkedClient = new Set();
function checkClient(file) {
  if (checkedClient.has(file)) return;
  checkedClient.add(file);
  const name = relative(root, file);
  if (name.split(sep).includes('server') || name.endsWith('.server.ts')) errors.push('Client reaches ' + name);
  for (const { dependency, specifier } of edges.get(file)) {
    if (forbiddenClient.has(specifier) || specifier.startsWith('node:')) errors.push('Client reaches ' + specifier + ' via ' + name);
    if (dependency) checkClient(dependency);
  }
}

for (const file of files) visitNode(file);
for (const file of client) checkClient(file);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`FSD: ${files.size} modules and ${client.length} client entry points passed.`);
}
