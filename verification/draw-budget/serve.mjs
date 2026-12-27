// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };

/** 구운 게임 하나를 이 맥에서만 연다. 앞 폴더에 없는 파일은 뒤 폴더에서 찾는다. 로그인과 서버 자료는 빈 답을 준다. */
export async function serveBuild(folders) {
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(request.url.split('?')[0]));
    if (path.startsWith('/api/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end(path === '/api/me/places' ? '{"places":[]}' : '{}');
    const file = folders.map(folder => join(folder, path)).find(each => existsSync(each) && statSync(each).isFile());
    if (!file) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': statSync(file).size });
    createReadStream(file).pipe(response);
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.on('listening', resolve));
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } };
}
