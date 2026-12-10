import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';

const host = '127.0.0.1';
const project = new URL('../../', import.meta.url);
const sources = {
  google: 'https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_ad_samples&sz=640x480&cust_params=sample_ct%3Dlinear&ciu_szs=300x250%2C728x90&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp',
  iab: 'https://raw.githubusercontent.com/InteractiveAdvertisingBureau/VAST_Samples/master/VAST%204.2%20Samples/Event_Tracking-test.xml',
};
const image = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="256" viewBox="0 0 512 256">
<path fill="#114e72" d="M0 0h512v256H0z"/><path fill="#f3b623" d="M48 184l108-114 90 114z"/>
<circle cx="343" cy="105" r="53" fill="#3ce1bb"/><path fill="#f2fbff" d="M272 180h154v22H272z"/></svg>`;
const iframe = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>교차 출처 광고</title>
<body style="margin:0;background:#d1397e;color:white;display:grid;place-items:center;height:100vh;
font:bold 26px system-ui">교차 출처 광고</body></html>`;

const assetFiles = new Map([
  ['/', ['index.html', 'text/html']],
  ['/scene.mjs', ['scene.mjs', 'text/javascript']],
  ['/adapters.mjs', ['adapters.mjs', 'text/javascript']],
  ['/viewability.mjs', ['viewability.mjs', 'text/javascript']],
  ['/three.module.js', ['node_modules/three/build/three.module.js', 'text/javascript', project]],
  ['/three.core.js', ['node_modules/three/build/three.core.js', 'text/javascript', project]],
  ['/CSS3DRenderer.js', ['node_modules/three/examples/jsm/renderers/CSS3DRenderer.js', 'text/javascript', project]],
]);

function reply(response, status, type, body, headers = {}) {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers }).end(body);
}

function listen(handler) {
  return createServer((request, response) => {
    Promise.resolve(handler(request, response)).catch(error =>
      reply(response, 502, 'text/plain', error.message));
  }).listen(0, host);
}

const media = listen((request, response) => {
  const path = new URL(request.url, `http://${host}`).pathname;
  if (path === '/creative-open.svg' || path === '/creative-closed.svg') {
    const headers = path === '/creative-open.svg' ? { 'Access-Control-Allow-Origin': '*' } : {};
    return reply(response, 200, 'image/svg+xml', image, headers);
  }
  if (path === '/display') return reply(response, 200, 'text/html; charset=utf-8', iframe);
  reply(response, 404, 'text/plain', '');
});
await once(media, 'listening');
const mediaOrigin = `http://${host}:${media.address().port}`;
const events = [];

const page = listen(async (request, response) => {
  const url = new URL(request.url, `http://${host}`);
  if (url.pathname === '/config') {
    return reply(response, 200, 'application/json', JSON.stringify({ mediaOrigin }));
  }
  if (url.pathname === '/vast') {
    const source = url.searchParams.get('source') === 'iab' ? sources.iab : sources.google;
    const tag = new URL(source);
    if (source === sources.google) tag.searchParams.set('correlator', String(Date.now()));
    const sample = await fetch(tag, { signal: AbortSignal.timeout(12000) });
    if (!sample.ok) throw new Error(`VAST HTTP ${sample.status} (${tag.hostname})`);
    return reply(response, 200, 'application/xml', await sample.text());
  }
  if (url.pathname === '/track' && request.method === 'GET') {
    const entry = Object.fromEntries(url.searchParams);
    events.push({ ...entry, receivedMs: performance.now() });
    return reply(response, 204, 'text/plain', '');
  }
  if (url.pathname === '/events') {
    return reply(response, 200, 'application/json', JSON.stringify(events));
  }
  if (url.pathname === '/hidden-probe') {
    return reply(response, 200, 'text/html; charset=utf-8', '<!doctype html><html lang="ko"><title>두 번째 페이지</title>');
  }
  if (url.pathname === '/favicon.ico') return reply(response, 204, 'text/plain', '');
  const asset = assetFiles.get(url.pathname);
  if (!asset) return reply(response, 404, 'text/plain', '');
  const [file, type, base = import.meta.url] = asset;
  const headers = url.pathname === '/' ? { 'Cache-Control': 'max-age=0' } : {};
  reply(response, 200, `${type}; charset=utf-8`, await readFile(new URL(file, base)), headers);
});
await once(page, 'listening');

const configuration = { pid: process.pid, page: `http://${host}:${page.address().port}`, media: mediaOrigin };
console.log(JSON.stringify(configuration));
process.send?.(configuration);

const close = () => {
  for (const server of [page, media]) {
    server.close();
    server.closeAllConnections();
  }
  if (process.connected) process.disconnect();
};
process.once('SIGINT', close);
process.once('SIGTERM', close);
if (process.connected) process.once('disconnect', close);
