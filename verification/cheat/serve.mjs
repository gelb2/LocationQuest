// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 치트 빌드를 여는 작은 서버. `npm run cheat` 는 이 맥에서만, `npm run cheat -- --lan` 은 같은 와이파이의 휴대폰에서도 연다.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { editsOf } from '../../src/shared/buildings/publish.mjs';
import { defaultsText } from '../../scripts/argos-copy-defaults.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const built = join(root, '.local-data/cheat-build');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
export const battlePath = '/game-map/index.html?city=seoul&view=3d&battle=1&light=day';

/** 지도는 치트 빌드에서, 소리는 게임 모드의 원본 폴더에서 읽는다. */
export function fileFor(url) {
  let path;
  try { path = normalize(decodeURIComponent(url.split('?')[0])); } catch { return undefined; }
  if (path.startsWith('/game-map/')) return join(built, path);
  if (path.startsWith('/game-mode/')) return join(root, 'game-mode/public', path.slice('/game-mode/'.length));
  return join(root, 'public', path);
}

export async function serveCheat({ port = 0, host = '127.0.0.1' } = {}) {
  if (!existsSync(join(built, 'game-map/index.html'))) throw new Error('치트 빌드가 없습니다. 먼저 npm run build:cheat 를 실행하세요.');
  const server = createServer((request, response) => {
    if (request.url === '/') return response.writeHead(302, { Location: battlePath }).end();
    // 로그인하지 않은 방문자의 답이다.
    if (request.url.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
    // 운영자가 고친 문구가 없을 때 쓰는 기본 문구다.
    if (request.url === '/api/map/argos-copy') return response.writeHead(200, { 'Content-Type': 'application/json' }).end(defaultsText());
    // 로컬에는 운영자가 배포한 변경이 없다. 코스와 건물은 공개 API의 첫 배포 전 응답을 쓴다.
    if (request.url === '/api/map/tours' || request.url === '/api/map/argos-course')
      return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"v":1,"revision":0,"content":{}}');
    if (request.url === '/api/map/buildings/seoul/edits')
      return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(editsOf('seoul')));
    const file = fileFor(request.url);
    const found = file && statSync(file, { throwIfNoEntry: false });
    if (!found?.isFile()) return response.writeHead(404).end();
    const head = { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
    if (range && +range[1] < found.size) {
      const start = +range[1], end = Math.min(range[2] ? +range[2] : Infinity, found.size - 1);
      response.writeHead(206, { ...head, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${found.size}` });
      return createReadStream(file, { start, end }).pipe(response);
    }
    response.writeHead(200, { ...head, 'Content-Length': found.size });
    createReadStream(file).pipe(response);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, resolve); });
  return { server, port: server.address().port };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lan = process.argv.includes('--lan'), { port } = await serveCheat({ port: Number(process.env.PORT) || 4310, host: lan ? '0.0.0.0' : '127.0.0.1' });
  console.log(`http://127.0.0.1:${port}/`);
  if (lan) for (const list of Object.values(networkInterfaces())) for (const { family, internal, address } of list) if (family === 'IPv4' && !internal) console.log(`http://${address}:${port}/`);
}
