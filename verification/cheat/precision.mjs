// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 셰이더 정밀도 시험을 연다. 게임 빌드가 필요 없는 페이지 하나이고 브라우저마다 1분 안팎이 걸린다. 결과는 터미널과 `--out` 폴더에 적는다.
// node verification/cheat/precision.mjs [--in=webkit,chrome] [--in=safari] [--lan] [--ms=24000] [--port=4650] [--out=폴더]
// webkit 은 Playwright 의 WebKit, chrome 은 설치된 Chrome 이다. safari 는 이 맥의 Safari 에 탭을 열고, --lan 은 같은 와이파이의 휴대폰에서 열 주소를 적고 기다린다.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { webkit } from 'playwright-core';
import { launchGameChrome } from './chrome.mjs';
import { holdGpu } from './gpu-lock.mjs';
import { lines } from './precision-judge.mjs';

const args = process.argv.slice(2), value = name => args.find(arg => arg.startsWith('--' + name + '='))?.split('=')[1], lan = args.includes('--lan');
const names = lan ? ['phone'] : (value('in') ?? 'webkit,chrome').split(',').filter(Boolean), out = resolve(value('out') ?? '.local-data/precision'), known = ['webkit', 'chrome', 'safari', 'phone'];
if (names.some(name => !known.includes(name))) throw new Error('--in 에는 webkit, chrome, safari 를 적습니다');
const files = { '/': ['precision-page.html', 'text/html; charset=utf-8'], '/precision-page.js': ['precision-page.js', 'text/javascript'], '/precision-judge.mjs': ['precision-judge.mjs', 'text/javascript'], '/precision-shaders.mjs': ['precision-shaders.mjs', 'text/javascript'] };
let arrived = () => {};
const server = createServer((request, response) => {
  const path = request.url.split('?')[0];
  if (request.method === 'POST' && path === '/result') {
    let text = '';
    request.setEncoding('utf8').on('data', part => { text += part; if (text.length > 4e6) request.destroy(); }).on('end', () => { response.writeHead(204).end(); try { arrived(JSON.parse(text)); } catch { console.error('읽을 수 없는 결과를 받음'); } });
    return;
  }
  if (!files[path]) return response.writeHead(404).end();
  const [file, type] = files[path];
  response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(readFileSync(new URL(file, import.meta.url)));
});
await new Promise((done, fail) => { server.once('error', fail); server.listen(Number(value('port')) || 0, lan ? '0.0.0.0' : '127.0.0.1', done); });
const { port } = server.address(), query = value('ms') ? '?ms=' + Number(value('ms')) : '', address = `http://127.0.0.1:${port}/${query}`;

/** 결과가 올 때까지 기다린다. 휴대폰은 사람이 열 때까지 30분, 나머지는 5분이다. */
function awaited(minutes) {
  const told = new Promise((done, fail) => { const timer = setTimeout(() => fail(new Error(minutes + '분 안에 결과가 오지 않음')), minutes * 60000); arrived = report => { clearTimeout(timer); done(report); }; });
  // 페이지를 열다가 멈추면 이 약속을 기다리는 곳이 없다.
  told.catch(() => {});
  return told;
}
async function measured(name) {
  if (name === 'phone') {
    for (const { family, internal, address: host } of Object.values(networkInterfaces()).flat()) if (family === 'IPv4' && !internal) console.log(`휴대폰에서 연다: http://${host}:${port}/${query}`);
    return awaited(30);
  }
  if (name === 'safari') { const told = awaited(5); execFileSync('open', ['-a', 'Safari', address]); return told; }
  const browser = name === 'chrome' ? await launchGameChrome({ audible: false, report: {} }) : await webkit.launch({ headless: true });
  try {
    const page = await browser.newPage(), told = awaited(5), broken = new Promise((_, fail) => { page.on('pageerror', fail); page.on('crash', () => fail(new Error('탭이 죽음'))); });
    await page.goto(address);
    return { ...await Promise.race([told, broken]), version: browser.version() };
  } finally { await browser.close(); }
}

mkdirSync(out, { recursive: true });
// 휴대폰이 잴 때는 이 맥의 그래픽을 쓰지 않는다.
const free = lan ? () => {} : await holdGpu('LocationQuest precision');
let failed = 0;
try {
  for (const name of names) {
    console.log(`\n== ${name}`);
    try {
      const report = await measured(name);
      writeFileSync(join(out, name + '.json'), JSON.stringify(report, null, 1));
      console.log(lines(report).join('\n'));
      if (report.problem) failed++;
    } catch (error) { failed++; console.error(String(error.message).split('\n')[0]); }
  }
} finally { free(); server.close(); }
console.log('\n원자료와 번역된 글: ' + out);
process.exit(failed ? 1 : 0);
