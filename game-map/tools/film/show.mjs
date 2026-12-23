// 상영 페이지. 영상과 유튜브 플레이어를 나란히 띄우고 단추 하나로 함께 튼다. 음악 파일은 받지 않는다.
// node game-map/tools/film/show.mjs <영상.mp4> [--port 4245] [--no-open]
import { createServer } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: 'string', default: '4245' }, 'no-open': { type: 'boolean' } } });
if (!positionals[0]) { console.error('영상 파일을 적는다: node game-map/tools/film/show.mjs <영상.mp4>'); process.exit(1); }
const film = resolve(positionals[0]), page = new URL('show.html', import.meta.url), { size } = statSync(film);
const tracks = JSON.parse(readFileSync(new URL('../../../game-mode/src/ui/music-tracks.json', import.meta.url), 'utf8')), track = tracks.find(({ title }) => title.startsWith('Machinery Force'));

const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  if (pathname === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cache-Control': 'no-store' });
    response.end(readFileSync(page, 'utf8').replace('{{track}}', () => JSON.stringify(track)));
  } else if (pathname === '/film.mp4') {
    const part = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
    const from = part ? part[1] ? +part[1] : Math.max(0, size - +part[2]) : 0, to = part?.[1] && part[2] ? Math.min(+part[2], size - 1) : size - 1;
    if (from > to) { response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end(); return; }
    response.writeHead(part ? 206 : 200, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': to - from + 1, ...(part && { 'Content-Range': `bytes ${from}-${to}/${size}` }) });
    createReadStream(film, { start: from, end: to }).on('error', () => response.destroy()).pipe(response);
  } else response.writeHead(404).end();
});
server.listen(Number(values.port), 'localhost', () => {
  const url = `http://localhost:${server.address().port}/`;
  console.log(`${url}  끝낼 때는 Ctrl+C`);
  if (!values['no-open'] && process.platform === 'darwin') spawn('open', [url], { stdio: 'ignore' });
});
