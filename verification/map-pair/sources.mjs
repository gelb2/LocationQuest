// 정본: [2D 지도와 핀](../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { source } from './links.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const git = (args, input) => execFileSync('git', args, { cwd: root, input, maxBuffer: 64 << 20 });
const NUL = bytes => bytes.toString('utf8').split('\0').filter(Boolean);
const src = 'game-map/src/';

export function directory() {
  const files = new Map();
  for (const name of readdirSync(root + src, { recursive: true })) {
    const path = src + name;
    if (source(path)) files.set(path, name.endsWith('.json') ? '' : readFileSync(root + path, 'utf8'));
  }
  return files;
}

/** 땅 조각이나 원본 이미지 수만 개를 내리지 않고, Git에 올리는 코드만 한 번에 읽는다. */
export function snapshot(ref) {
  const entries = ref === ':' ? git(['ls-files', '-sz', '--', src]) : git(['ls-tree', '-rz', ref, '--', src]);
  const files = new Map(), order = [], hashes = [];
  for (const row of NUL(entries)) {
    const tab = row.indexOf('\t'), path = row.slice(tab + 1);
    if (!source(path)) continue;
    if (path.endsWith('.json')) { files.set(path, ''); continue; }
    const bits = row.slice(0, tab).split(' ');
    hashes.push(bits[ref === ':' ? 1 : 2]);
    order.push(path);
  }
  if (!order.length) return files;
  const data = git(['cat-file', '--batch'], hashes.join('\n') + '\n');
  let pos = 0;
  for (const path of order) {
    const line = data.indexOf(10, pos);
    const [, kind, size] = data.toString('ascii', pos, line).split(' ');
    if (kind !== 'blob' || !Number.isSafeInteger(+size)) throw Error('Git에서 지도 파일을 읽지 못했습니다. ' + path);
    files.set(path, data.toString('utf8', line + 1, line + 1 + Number(size)));
    pos = line + 2 + Number(size);
  }
  return files;
}

export const changed = (base, to) => NUL(git(['diff', '--name-only', '--no-renames', '-z', ...to === ':' ? ['--cached', base] : [base, to], '--', 'game-map/']));
export const asset = (ref, url) => git(['show', (ref === ':' ? ':' : ref + ':') + fileURLToPath(url).slice(root.length)]);
