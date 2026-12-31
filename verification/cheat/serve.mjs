// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 치트 빌드를 여는 작은 서버. `npm run cheat` 는 이 맥에서만, `npm run cheat -- --lan` 은 같은 와이파이의 휴대폰에서도 연다.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { editsOf } from '../../src/shared/buildings/publish.mjs';
import { directoryPath, directoryRoot, eventFile, seoulDirectory } from '../../scripts/seoul-directory.mjs';
import { defaultsText } from '../../scripts/argos-copy-defaults.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
// 앞선 빌드와 견줄 때는 LQ_CHEAT_BUILD 로 그 빌드의 폴더를 준다.
export const built = resolve(process.env.LQ_CHEAT_BUILD ?? join(root, '.local-data/cheat-build'));
export const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const homePath = '/game-map/home.html';

/** 지도는 치트 빌드(`from`)에서, 소리는 게임 모드의 원본 폴더에서 읽는다. */
export function fileFor(url, from = built) {
  let path;
  try { path = normalize(decodeURIComponent(url.split('?')[0])); } catch { return undefined; }
  if (path.startsWith('/game-map/')) return join(from, path);
  if (path.startsWith('/game-mode/')) return join(root, 'game-mode/public', path.slice('/game-mode/'.length));
  return join(root, 'public', path);
}

/** 로컬에 없는 운영 API의 답. 로그인하지 않은 방문자이고, 운영자가 고친 문구와 배포한 변경이 없는 첫 배포 전의 답이다. */
export function visitorAnswer(path) {
  if (path.startsWith('/api/me/')) return '{"places":[]}';
  if (path === '/api/map/argos-copy') return defaultsText();
  if (path === '/api/visits') return '{}';
  if (['/api/map/tours', '/api/map/sights', '/api/map/argos-course'].includes(path)) return '{"v":1,"revision":0,"content":{}}';
  const [, city] = /^\/api\/map\/buildings\/([a-z]+)\/edits$/.exec(path) ?? [];
  if (city) return JSON.stringify(editsOf(city));
}

/** 지정한 빌드를 연다. 자동 검사에서 행사를 확인하려면 공개 자료 폴더도 넘긴다. */
export async function serveCheat({ port = 0, host = '127.0.0.1', from = built, directory } = {}) {
  if (!existsSync(join(from, 'game-map/index.html'))) throw new Error('치트 빌드가 없습니다. 먼저 npm run build:cheat 를 실행하세요.');
  const pages = new Map();
  if (directory) {
    for (const [name, text] of seoulDirectory(directory)) pages.set(directoryPath(name), [types[extname(name)], text]);
  } else {
    pages.set('/' + eventFile, [types['.json'], '{"events":[],"places":[]}']);
  }
  const server = createServer((request, response) => {
    // 주소에 적은 debug, seed 는 첫 화면까지 들고 간다.
    if (/^\/(?:\?|$)/.test(request.url)) return response.writeHead(302, { Location: homePath + request.url.slice(1) }).end();
    const page = pages.get(request.url.split('?', 1)[0]);
    if (page) return response.writeHead(200, { 'Content-Type': page[0], 'Cache-Control': 'no-cache' }).end(page[1]);
    const said = visitorAnswer(request.url);
    if (said) return response.writeHead(200, { 'Content-Type': 'application/json' }).end(said);
    const file = fileFor(request.url, from);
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
  const directory = directoryRoot();
  const ready = existsSync(join(directory, eventFile));
  if (!ready) console.warn('서울 행사 자료가 없어 지도와 전투만 엽니다. ' + directory);
  const lan = process.argv.includes('--lan'), { port } = await serveCheat({ directory: ready ? directory : undefined, port: Number(process.env.PORT) || 4310, host: lan ? '0.0.0.0' : '127.0.0.1' });
  console.log(`http://127.0.0.1:${port}/`);
  if (lan) for (const list of Object.values(networkInterfaces())) for (const { family, internal, address } of list) if (family === 'IPv4' && !internal) console.log(`http://${address}:${port}/`);
}
