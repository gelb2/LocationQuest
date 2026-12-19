// 같은 방향으로 찍기: 기존 closeups.mjs를 --list --settings --public으로 부른다(설계 10.6의 4). 브라우저는 순서표(heavy.sh browser)로만 띄운다.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HUB, LIB, locate, OUT, REPO } from './paths.mjs';

const HEAVY = process.env.LQ_HEAVY ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/tools/factory/run/heavy.sh');
export const publicRoot = () => process.env.LQ_AGENTS_PUBLIC ?? join(OUT, 'map/public');

/** 명단 한 건과 사진 카메라를 closeups 입력으로 쓴다. 명단 옆 references.json은 배열이다(closeups의 fromList가 읽는 모양). */
export function writeCaptureInput({ dir, landmark, height, front, reach = 10, door = 3, photos }) {
  mkdirSync(dir, { recursive: true });
  const entry = { id: landmark.id, name: landmark.name, kind: landmark.kind, zone: landmark.zone, lat: landmark.lat, lon: landmark.lon, height, front, reach, door, city: 'seoul' };
  writeFileSync(join(dir, 'list.json'), JSON.stringify([entry], null, 1));
  writeFileSync(join(dir, 'references.json'), JSON.stringify(photos.map(photo => ({ landmark: landmark.id, file: photo.path, camera: photo.camera, credit: photo.credit ?? photo.title ?? '', title: photo.title })), null, 1));
  return join(dir, 'list.json');
}

/** closeups.mjs를 돌린다. 결과 폴더의 result.json과 시트 파일 이름을 돌려준다. 실패 목록은 그대로 담는다(가림 칸이 하나 있어도 비교 시트는 나온다). */
/** 그 조각을 가진 지도 빌드를 고른다: 이 실행기의 빌드(청량리 조각)가 먼저, 없으면 본 체크아웃의 `public`(지금 배포되는 지도 전체). */
export function findPublic(tile) {
  for (const root of [publicRoot(), join(HUB, 'public')]) {
    const index = join(root, 'game-map/cities/seoul/tiles/index.json');
    try { if (JSON.parse(readFileSync(index, 'utf8')).tiles?.[tile]) return root; } catch { /* 다음 후보 */ }
  }
  return null;
}

export async function capture({ listFile, settingsDir, outDir, id, timeoutMinutes = 25, publicDir = publicRoot() }) {
  // 기본은 shoot.mjs(closeups.mjs와 같은 구도·시트에 카메라 준비 단계를 더한 것). LQ_CAPTURE=closeups이면 closeups.mjs를 그대로 부른다.
  const closeups = process.env.LQ_CAPTURE === 'closeups' ? locate('game-map/tools/closeups.mjs') : { path: join(LIB, 'shoot.mjs'), root: REPO, from: 'agents' };
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  if (!existsSync(join(publicDir, 'game-map/index.html'))) throw new Error(`지도 빌드가 없다: ${publicDir}`);
  const args = [HEAVY, 'browser', 'node', '--max-old-space-size=3000', closeups.path, outDir, '--list', listFile, '--settings', settingsDir, '--public', publicDir, '--only', `^${id}$`];
  const child = spawn('bash', args, { cwd: closeups.root, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', d => log += d); child.stderr.on('data', d => log += d);
  // 시간 제한은 순서표를 통과해 브라우저가 뜬 때부터 센다(shoot.mjs가 `시작`을 낸다). 순서표에서 기다리는 시간은 세지 않는다.
  let timer = null;
  child.stdout.on('data', data => { if (!timer && String(data).includes('시작')) timer = setTimeout(() => child.kill('SIGTERM'), timeoutMinutes * 60e3); });
  const code = await new Promise(done => child.on('close', done));
  if (timer) clearTimeout(timer);
  writeFileSync(join(outDir, 'capture.log'), log);
  const resultFile = join(outDir, 'result.json');
  const result = existsSync(resultFile) ? JSON.parse(readFileSync(resultFile, 'utf8')) : { items: [], failures: ['result.json이 없다'] };
  return { code, result, log, closeupsFrom: closeups.from };
}
