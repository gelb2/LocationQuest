// 촬영용 서버. 지도 빌드를 이 맥 안에서만 열고, 촬영 장치와 받은 그림의 길을 함께 낸다.
import { createServer } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), source = resolve(here, '../../src'), home = resolve(here, '../../..');
const types = { '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.js': 'text/javascript', '.html': 'text/html;charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };

/** 고층 건물 둘이 함께 무너지면 게임이 미리 만든 조각 칸이 모자라 벽부터 거둔다. 촬영에서는 내주는 빌드 파일의 칸 수만 여덟 배로 올린다. */
function roomy(file) {
  const code = readFileSync(file, 'utf8');
  if (!code.includes('절단 조각 준비량')) return code;
  const more = code.replace(/(\.pool=new \w+\()(\w+)(,\(\)=>)/, '$1$2*8$3');
  if (more === code) throw new Error('조각 칸을 찾지 못했다: ' + file);
  return more;
}

/** `build` 은 game-map 과 game-mode 가 함께 있는 빌드 폴더, `onFrame(번호, 그림)` 은 다 받은 뒤 답한다. */
export async function openServer(build, onFrame) {
  const roots = [['/__film/', here], ['/__src/', source], ['/__units/', resolve(home, 'game-mode/src/enemies/units')], ['/__scout/', resolve(home, '.local-data/film/scout')], ['/', build]];
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    try {
      if (url.pathname === '/__frame') {
        const parts = [];
        for await (const part of request) parts.push(part);
        await onFrame(Number(url.searchParams.get('n')), Buffer.concat(parts));
        response.writeHead(204).end();
        return;
      }
      if (url.pathname.startsWith('/api/me/')) { response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}'); return; }
      const path = decodeURIComponent(url.pathname === '/' ? '/game-map/index.html' : url.pathname);
      const [prefix, root] = roots.find(([start]) => path.startsWith(start)), file = resolve(root, path.slice(prefix.length));
      if (!file.startsWith(resolve(root) + '/') || !statSync(file).isFile()) throw new Error('없는 파일');
      if (prefix === '/' && /\/cut-[\w-]+\.js$/.test(file)) { const code = roomy(file); response.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-store' }).end(code); return; }
      response.writeHead(200, { 'Content-Length': statSync(file).size, 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': prefix === '/' ? 'max-age=3600' : 'no-store' });
      createReadStream(file).on('error', () => response.destroy()).pipe(response);
    } catch (error) {
      if (url.pathname === '/__frame') console.error(error);
      response.writeHead(url.pathname === '/__frame' ? 500 : 404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: 'http://127.0.0.1:' + server.address().port, close() { server.closeAllConnections(); server.close(); } };
}
