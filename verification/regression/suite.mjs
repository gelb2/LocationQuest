// 정본 [브랜치 관리](../../BRANCH-MANAGEMENT.md). 자동 훅에서 이 모듈을 부르지 않는다.
import { spawn } from 'node:child_process';
import { open, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { root } from './build.mjs';

const libraries = [
  'battle-hotpath', 'cheat', 'draw-budget', 'draw-rules', 'frame-parts',
  'glsl', 'map-structure', 'street-boxes', 'regression',
];

export function summary(log, code) {
  const counts = {};
  for (const name of ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo', 'duration_ms']) {
    const value = log.match(new RegExp('^ℹ ' + name + ' ([0-9.]+)$', 'm'));
    counts[name] = value ? Number(value[1]) : null;
  }
  const failures = [...new Set(log.split('\n').filter(line => line.startsWith('✖ ') && !line.includes('failing tests:'))
    .map(line => line.replace(/ \([0-9.]+ms\)$/, '').slice(2, 202)))];
  const passed = code === 0 && counts.tests > 0 && counts.pass === counts.tests &&
    ['fail', 'cancelled', 'skipped', 'todo'].every(name => counts[name] === 0) && !failures.length;
  return { passed, code, ...counts, failures };
}

export async function filesFor(kind) {
  if (kind === 'map') {
    const files = (await readdir(join(root, 'game-map/src'))).filter(name => name.endsWith('.test.js'));
    return files.map(name => 'src/' + name).sort();
  }
  if (kind !== 'tools') throw Error('알 수 없는 검사 범위');
  const files = [];
  for (const group of libraries) {
    const dir = 'verification/' + group;
    const all = (await readdir(join(root, dir))).filter(name => name.endsWith('.test.mjs'));
    if (!all.length) throw Error(dir + ' 시험이 없습니다.');
    for (const name of all) files.push(dir + '/' + name);
  }
  return files.sort();
}

export async function suite(kind, output) {
  const files = await filesFor(kind);
  if (!files.length) throw Error('시험 파일이 없습니다.');
  const cwd = kind === 'map' ? join(root, 'game-map') : root;
  const file = join(output, kind + '.log');
  const log = await open(file, 'wx');
  let code;
  try {
    code = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--no-warnings', '--test', '--test-concurrency=2', '--test-reporter=spec', ...files],
        { cwd, stdio: ['ignore', log.fd, log.fd], env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
      child.once('error', reject);
      child.once('close', (value, signal) => resolve(signal || value));
    });
  } finally { await log.close(); }
  return { files: files.length, ...summary(await readFile(file, 'utf8'), code) };
}
