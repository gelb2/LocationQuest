// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 맥과 갤럭시에서 같은 정적 파일과 공개 초기값을 읽는다. verification/cheat/serve.mjs의 시험 응답을 쓴다.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { editsOf } from '../../src/shared/buildings/publish.mjs';
import { defaultsText } from '../../scripts/argos-copy-defaults.mjs';
import { distPath } from './folders.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const homePath = '/game-map/home.html';

/** 지도는 각 판에서, 소리는 게임 모드의 원본 폴더에서 읽는다. */
function fileFor(url, built, mode) {
  if (!url.startsWith('/')) return;
  let path;
  try { path = normalize(decodeURIComponent(url.split('?')[0])); } catch { return undefined; }
  if (path.includes('\0')) return;
  if (path.startsWith('/game-map/')) return join(built, path);
  if (path.startsWith('/game-mode/')) return join(mode, path.slice('/game-mode/'.length));
  return join(root, 'public', path);
}

export async function serveSide(side, folder) {
  assert.ok(['a', 'b', 'c', 'material', 'probe', 'cheat'].includes(side));
  const built = distPath(folder ?? join(root, '.local-data', side === 'cheat' ? 'cheat-build' : 'dist/' + side));
  const mode = existsSync(join(built, 'game-mode/audio/sounds.json')) ? join(built, 'game-mode') : join(root, 'game-mode/public');
  const server = createServer((request, response) => {
    if (/^\/ready-[0-9]+$/.test(request.url)) {
      return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<title>LocationQuest 잔해 시험</title>');
    }
    // 주소에 적은 debug, seed, season 은 첫 화면까지 들고 간다.
    if (/^\/(?:\?|$)/.test(request.url)) return response.writeHead(302, { Location: homePath + request.url.slice(1) }).end();
    // 로그인하지 않은 방문자의 답이다.
    if (request.url.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
    // 운영자가 고친 문구가 없을 때 쓰는 기본 문구다.
    if (request.url === '/api/map/argos-copy') return response.writeHead(200, { 'Content-Type': 'application/json' }).end(defaultsText());
    // 로컬에는 운영자가 배포한 변경이 없다. 코스와 행사·명소, 건물은 공개 API의 첫 배포 전 응답을 쓴다.
    if (['/api/map/tours', '/api/map/sights', '/api/map/argos-course'].includes(request.url))
      return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"v":1,"revision":0,"content":{}}');
    if (request.url === '/api/map/buildings/seoul/edits')
      return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(editsOf('seoul')));
    if (request.url === '/api/failures') return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
    const file = fileFor(request.url, built, mode);
    const found = file && statSync(file, { throwIfNoEntry: false });
    if (!found?.isFile()) return response.writeHead(404).end();
    const head = { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
    if (request.method === 'HEAD') return response.writeHead(200, {...head, 'Content-Length': found.size}).end();
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
    if (range && +range[1] < found.size && (!range[2] || +range[2] >= +range[1])) {
      const start = +range[1], end = Math.min(range[2] ? +range[2] : Infinity, found.size - 1);
      response.writeHead(206, { ...head, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${found.size}` });
      return createReadStream(file, { start, end }).pipe(response);
    }
    response.writeHead(200, { ...head, 'Content-Length': found.size });
    createReadStream(file).pipe(response);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return {
    port: server.address().port,
    close() {
      return new Promise(resolve => {
        server.close(resolve);
        server.closeAllConnections();
      });
    },
  };
}
