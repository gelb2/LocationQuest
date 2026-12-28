// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./sizes.py', import.meta.url));

/** 지울 차례대로 준 경로마다 겉보기 크기와, 앞의 것을 지운 뒤에 새로 비는 양(바이트). 비는 양을 모두 더하면 다 지웠을 때 비는 양이다. */
export function sizes(paths) {
  if (!paths.length) return new Map();
  const { status, stdout, stderr, error } = spawnSync('python3', ['-I', script], { input: JSON.stringify(paths), encoding: 'utf8', maxBuffer: 1 << 26, timeout: 300000 });
  if (status !== 0) throw new Error('비는 양을 세지 못함: ' + (error?.message ?? stderr.trim().split('\n').at(-1)));
  return new Map(JSON.parse(stdout).map(row => [row.path, row]));
}
export const shown = bytes => bytes >= 1e9 ? (bytes / 1e9).toFixed(2) + ' GB' : bytes >= 1e6 ? Math.round(bytes / 1e6) + ' MB' : bytes >= 1e3 ? Math.round(bytes / 1e3) + ' KB' : bytes + ' B';
