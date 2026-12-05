// node verification/measure-visitor-home.mjs <port> [host] — the visitor home without a session on a running app: 200 requests one
// after another, then 300 at once, three rounds. Prints p50·p95·max, the time to the last of the 300 and the cache header.
// 정본: [방문자 첫 화면](../INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면)
import http from 'node:http';

const port = Number(process.argv[2]), host = process.argv[3] ?? 'preview.example';
if (!port) throw new Error('사용법: node verification/measure-visitor-home.mjs <포트> [웹 주소의 Host]');
const call = agent => new Promise(done => {
  const began = performance.now();
  const request = http.request({ host: '127.0.0.1', port, path: '/', agent, headers: { host } }, response => {
    let size = 0;
    response.on('data', part => { size += part.length; });
    response.on('end', () => done({ ms: performance.now() - began, status: response.statusCode, size, cache: response.headers['x-nextjs-cache'] ?? '' }));
  });
  request.on('error', error => done({ ms: performance.now() - began, status: error.code }));
  request.end();
});
const stats = values => {
  values.sort((a, b) => a - b);
  const at = share => +values[Math.floor((values.length - 1) * share)].toFixed(2);
  return { p50: at(0.5), p95: at(0.95), max: at(1) };
};

const single = new http.Agent({ keepAlive: true, maxSockets: 1 });
const first = await call(single);
console.log(JSON.stringify({ status: first.status, bytes: first.size, cache: first.cache }));
for (let round = 1; round <= 3; round++) {
  const one = [];
  for (let n = 0; n < 200; n++) one.push(await call(single));
  const many = new http.Agent({ keepAlive: true, maxSockets: 300 });
  const began = performance.now();
  const burst = await Promise.all(Array.from({ length: 300 }, () => call(many)));
  const last = Math.round(performance.now() - began);
  many.destroy();
  console.log(JSON.stringify({ round, oneByOne: stats(one.map(item => item.ms)), together300: { ...stats(burst.map(item => item.ms)), last,
    failed: burst.filter(item => item.status !== 200).map(item => item.status), cache: [...new Set(burst.map(item => item.cache))] } }));
}
single.destroy();
