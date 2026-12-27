// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

export function distPath(folder) {
  const absolute = resolve(folder);
  const dir = basename(absolute) === 'game-map' && existsSync(join(absolute, 'index.html')) ? dirname(absolute) : absolute;
  assert.ok(existsSync(join(dir, 'game-map/index.html')), 'game-map/index.html이 없는 폴더 ' + dir);
  return realpathSync(dir);
}
export function identify(folder) {
  const dir = distPath(folder), map = join(dir, 'game-map');
  const list = readFileSync(join(map, 'battle-prefetch.json')), files = JSON.parse(list);
  const hash = createHash('sha256').update(list).update(readFileSync(join(map, 'index.html')));
  let grouped = false;
  for (const file of files) {
    const source = readFileSync(join(map, file));
    if (source.includes('Ruin wall shadows')) grouped = true;
    hash.update(source);
  }
  const music = join(dir, 'game-mode/audio/sounds.json');
  const audio = existsSync(music) ? join(dir, 'game-mode') : resolve(import.meta.dirname, '../../game-mode/public');
  hash.update(readFileSync(join(audio, 'audio/sounds.json')));
  return { dir, audio, assets: hash.digest('hex'), grouped, files: files.length };
}
export function pairOf(folders) {
  const [a, b] = folders.map(identify);
  assert.notEqual(a.assets, b.assets, '두 판의 전투 입력이 같습니다. 각 판의 빌드 경로를 확인하세요.');
  return { a, b };
}

// 실행을 시작한 뒤 245초에는 Chrome을 닫기 시작한다. GPU 줄의 280초 상한에 닿기 전에 정리한다.
export const remaining = elapsedMs => Math.max(1, 245000 - elapsedMs);
export const nextFits = (elapsed, first) => elapsed + Math.ceil(first * 1.25) < 240;
