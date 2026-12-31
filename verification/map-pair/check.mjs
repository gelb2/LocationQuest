// 정본: [2D 지도와 핀](../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { links, lostLinks, missingView, shared, source } from './links.mjs';
import { asset, changed, directory, snapshot } from './sources.mjs';

const wallFile = 'game-map/src/pixel-real/wall-inks.json';
const colorData = file => file === wallFile || file.startsWith('game-map/public/assets/facades/') || file.endsWith('/pixel-finishes.mjs');

export async function staleWallNames(read = readFile) {
  const { output, wallInks } = await import('../../game-map/tools/factory/materials/pixel-finishes.mjs');
  const expected = await wallInks(read), current = JSON.parse(await read(output));
  if (expected.size !== current.size || expected.repeatM !== current.repeatM || !current.colors) return ['크기 또는 반복 간격'];
  const keys = new Set([...Object.keys(expected.colors), ...Object.keys(current.colors)]);
  return [...keys].filter(key => !isDeepStrictEqual(expected.colors[key], current.colors[key]));
}

export async function checkPair(args) {
  let paths, to, base;
  if (args.length) {
    if (args[0] === '--staged' && args.length === 1) { base = 'HEAD'; to = ':'; }
    else if (args[0] === '--base' && args.length === 2 && !args[1].startsWith('-')) { base = args[1]; to = 'HEAD'; }
    else throw Error('검사할 범위는 --staged 또는 --base <커밋>으로 지정합니다.');
    paths = changed(base, to);
    if (!paths.some(file => source(file) || colorData(file) || /game-map\/(public|geodata|atlas)\//.test(file))) return;
  }
  const files = to ? snapshot(to) : directory(), after = { ...links(files), files };
  const errors = lostLinks(after);
  if (paths?.some(file => source(file) && file.startsWith('game-map/src/world-real/'))) {
    errors.push(...missingView(paths, links(snapshot(base)), after));
  }
  if (!paths || paths.some(colorData)) {
    const stale = await staleWallNames(to ? url => asset(to, url) : readFile);
    if (stale.length) errors.push('2D 벽 무늬가 3D 원본과 다릅니다. ' + stale.join(', ') + '\nnode game-map/tools/factory/materials/pixel-finishes.mjs');
  }
  if (!after.flat.has(wallFile)) errors.push('2D 지도에서 외벽 무늬를 읽는 경로가 없습니다.');
  if (errors.length) throw Error(errors.join('\n'));
  console.log('2D와 3D가 함께 읽는 지도 자료와 모형', shared.length + '개 확인');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await checkPair(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
