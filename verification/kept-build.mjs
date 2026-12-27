// 정본: [지도 조각 전달](../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)
// 투입 검사의 `모든 길`이 쓴다. 빌드한 결과물을 운영과 같은 캐시 규칙으로 내주고, 본문을 보낸 답만 바이트와 함께 적는다.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { besideWorker, mapFileKeeping, staticFileKeeping } from '../cloudflare/keep.mjs';
import { types, visitorAnswer } from './cheat/serve.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), noStore = 'private, no-store';

/** 운영에서 그 주소에 붙는 규칙. 조각과 건물의 낱개 파일은 워커가, 나머지는 정적 파일이 답한다. */
export function keepingOf(path) {
  const city = /^\/game-map\/cities\/[a-z-]+\/(.+)$/.exec(path)?.[1];
  if (extname(path) === '.html') return noStore;
  return city && !besideWorker(city) ? mapFileKeeping(path) : staticFileKeeping(path) ?? noStore;
}

/** `sent` 는 본문을 보낸 답 `{ path, at, bytes }` 의 차례다. 브라우저가 둔 파일이 그대로라고 304로 답한 것은 적지 않는다. */
export async function serveKept(folder) {
  const sent = [], places = path => [join(folder, path), ...path.startsWith('/game-mode/') ? [join(root, 'game-mode/public', path.slice('/game-mode/'.length))] : [], join(root, 'public', path)];
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://build').pathname)), asked = path === '/' ? '/game-map/home.html' : path;
    // 행사 목록은 날마다 저장소에 올라가고 빌드에는 없다.
    const said = path === '/seoul-events/map.json' ? '{"events":[],"places":[]}' : visitorAnswer(path);
    if (said) return response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': noStore }).end(said);
    const file = places(asked).find(each => statSync(each, { throwIfNoEntry: false })?.isFile());
    if (!file) return response.writeHead(404).end();
    const { size, mtimeMs } = statSync(file), etag = `"${size.toString(16)}-${Math.floor(mtimeMs).toString(16)}"`, keeping = keepingOf(asked);
    const head = { 'Cache-Control': keeping, ...keeping !== noStore && { ETag: etag } };
    if (keeping !== noStore && request.headers['if-none-match'] === etag) return response.writeHead(304, head).end();
    sent.push({ path, at: Date.now(), bytes: size });
    response.writeHead(200, { ...head, 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size });
    createReadStream(file).pipe(response);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { origin: `http://127.0.0.1:${server.address().port}`, sent, close: () => new Promise(done => { server.close(done); server.closeAllConnections(); }) };
}
