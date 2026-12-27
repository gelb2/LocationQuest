// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 장면 검사의 답을 읽은 소스와 자료의 해시로 기억한다. 한 글자라도 다르면 답을 버린다.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repository } from './frustum-ban.mjs';

/** 게임의 소스, 검사의 소스, 묶음의 판. 지도 자료는 검사가 실제로 읽은 파일만 더한다. */
const sources = ['game-map/src', 'game-mode/src', 'verification/draw-rules', 'verification/leaks', 'verification/battle-open', 'verification/test-gate/budget.mjs', 'verification/check-draw-scene.mjs', 'package-lock.json'];

/** 파일마다의 이름과 내용을 차례로 섞은 해시. 없는 파일은 없다고 섞는다. */
export function hashOf(paths, root = repository) {
  const hash = createHash('sha256'), add = path => {
    const at = join(root, path);
    if (!existsSync(at)) { hash.update(`${path}\0없음\0`); return; }
    const bytes = readFileSync(at);
    hash.update(`${path}\0${bytes.length}\0`).update(bytes);
  };
  for (const path of paths) {
    let inside;
    try { inside = readdirSync(join(root, path), { recursive: true, withFileTypes: true }); } catch { add(path); continue; }
    for (const file of inside.filter(each => each.isFile()).map(each => join(each.parentPath, each.name).slice(root.length).replace(/^\//, '')).sort()) add(file);
  }
  return hash.digest('hex');
}

const placeOf = ({ device, part }, root) => join(root, '.local-data/draw-scene', `${device}-${part}.json`);
/** 앞서 본 답. 소스나 읽은 자료, 앞 벌에서 받은 것이 달라졌으면 없다. */
export function remembered(key, root = repository) {
  let kept;
  try { kept = JSON.parse(readFileSync(placeOf(key, root), 'utf8')); } catch { return; }
  return kept.key === JSON.stringify(key) && kept.source === hashOf(sources, root) && kept.data === hashOf(kept.reads, root) ? kept : undefined;
}
export function remember(key, { view, reads }, root = repository) {
  const paths = [...reads].sort();
  mkdirSync(join(root, '.local-data/draw-scene'), { recursive: true });
  writeFileSync(placeOf(key, root), JSON.stringify({ key: JSON.stringify(key), source: hashOf(sources, root), data: hashOf(paths, root), reads: paths, view }));
}

/** 함께 열 벌의 수. 남은 메모리가 절반 이상이고 밀어낸 것이 1GB보다 적으면 넷을 함께 열고, 아니면 하나씩 연다. 한 벌은 1GB보다 적게 쓴다. 읽지 못하면 하나씩 연다. */
export function roomFor(run = (name, ...given) => execFileSync(name, given, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) {
  try {
    const swap = Number(/used = ([\d.]+)M/.exec(run('sysctl', '-n', 'vm.swapusage'))[1]), free = Number(/(\d+)%\s*$/.exec(run('memory_pressure', '-Q').trim())[1]);
    return swap < 1024 && free >= 50 ? 4 : 1;
  } catch { return 1; }
}
