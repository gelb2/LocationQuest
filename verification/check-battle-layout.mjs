// 정본: [전투 화면 배치](../design/BATTLE-CANON.md#카메라와-화면)
// 전투 HUD의 실제 마크업과 CSS를 3D 없이 창 없는 WebKit에 올리고 겹치는 사각형을 잰다. GPU를 쓰지 않는다.
// 사용: node verification/check-battle-layout.mjs [--root 저장소] [--shots 폴더] [--only 667x375,844x390]
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { webkit } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({ options: { root: { type: 'string', default: resolve(here, '..') }, shots: { type: 'string' }, only: { type: 'string' } } });
const out = mkdtempSync(join(tmpdir(), 'lq-hud-'));
await build({
  root: resolve(values.root, 'game-map'), configFile: false, logLevel: 'error',
  resolve: { alias: { '@repo': resolve(values.root) } },
  build: { outDir: out, emptyOutDir: true, minify: false, cssCodeSplit: false, modulePreload: false, copyPublicDir: false,
    lib: { entry: resolve(here, 'battle-layout/entry.js'), formats: ['es'], fileName: 'hud' },
    rollupOptions: { output: { inlineDynamicImports: true } } },
});
const files = readdirSync(out);
const script = readFileSync(join(out, files.find(name => /\.m?js$/.test(name))));
const style = readFileSync(join(out, files.find(name => name.endsWith('.css'))));
rmSync(out, { recursive: true });

// [너비, 높이, [왼쪽, 오른쪽, 아래 안전 영역], 마우스로 하는 데스크톱]
const only = values.only?.split(',');
const sizes = [
  [912, 420, [68, 68, 20]], [912, 420, [0, 0, 0]], [844, 390, [59, 59, 20]], [844, 390, [0, 0, 0]], [740, 360, [0, 0, 0]], [740, 360, [59, 59, 20]],
  [667, 375, [0, 0, 0]], [1920, 1080, [0, 0, 0]], [912, 310, [68, 68, 20]], [912, 310, [0, 0, 0]], [755, 297, [0, 0, 0]],
  [915, 412, [68, 68, 20]], [915, 412, [0, 0, 0]], [1180, 820, [0, 0, 20]], [1366, 1024, [0, 0, 20]],
  [1280, 720, [0, 0, 0], true], [1440, 900, [0, 0, 0], true], [1920, 1080, [0, 0, 0], true],
].filter(([width, height]) => !only || only.includes(width + 'x' + height));
const states = {
  '재생기 닫힘': ['ticker', 'log', 'bubble'],
  '재생기 열림': ['ticker', 'log', 'player', 'bubble'],
  '곡 목록': ['ticker', 'log', 'player', 'list'],
  '시계': ['ticker', 'log', 'time', 'bubble'],
  '재생기 뒤 시계': ['ticker', 'log', 'player', 'time'],
  '명령': ['log', 'player', 'command'],
  '멈춤': ['ticker', 'log', 'player', 'pause'],
  // 기록 화면은 전투를 덮고 연다. 누르는 자리와 본문 높이를 잰다.
  '기록': ['records'],
  // 신림동 도착의 결산 판은 전투를 멈추지 않는다. 읽고 누르는 조작과 겹치지 않아야 한다.
  '도착 결산': ['ticker', 'log', 'bubble', 'arrival'],
  '중단 결산': ['ticker', 'log', 'abort'],
};
const menu = name => name.startsWith('menu-');
function overlaps({ out: boxes }, state, phone) {
  const found = [], names = Object.keys(boxes);
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = names[i], b = names[j], p = boxes[a], q = boxes[b];
    // 스틱의 손가락 자리에는 누르는 것을 두지 않는다. 글과 말풍선은 손가락을 받지 않아 그 위에 뜬다.
    if ([a, b].includes('stickZone') && !['player', 'timePanel', 'timeKey', 'musicKey', 'records', 'pause', 'map', 'mode'].includes(a === 'stickZone' ? b : a) && !(a.startsWith('fire-') || b.startsWith('fire-'))) continue;
    // 무전과 말풍선이 모두 길어 판 위에 자리가 남지 않으면 판이 말풍선 아래쪽을 덮는다.
    if ((a === 'player' || a === 'timePanel') && b === 'bubble' && (boxes.ticker?.b ?? 0) + q.h + 20 > p.y) continue;
    // 말풍선은 음악·시각·기록 단추 위를 지난다. 글과 판, 타격·발사 단추와는 겹치지 않는다.
    if ((a === 'bubble' || b === 'bubble') && ![a, b].some(name => name.startsWith('breach-') || name.startsWith('fire-')) && !['ticker', 'log', 'map', 'cam', 'player', 'timePanel'].includes(a === 'bubble' ? b : a)) continue;
    // 명령·멈춤 메뉴는 어둡게 깐 조작판 위에 뜬다. 메뉴끼리, 그리고 읽고 누르는 것과 본다.
    if ((menu(a) || menu(b)) && [a, b].some(name => name === 'stick' || name.startsWith('fire-') || name === 'log')) continue;

    const x = Math.min(p.r, q.r) - Math.max(p.x, q.x), y = Math.min(p.b, q.b) - Math.max(p.y, q.y);
    if (x > .5 && y > .5) found.push(`${a}↔${b} ${Math.round(x)}×${Math.round(y)}`);
  }
  return found;
}

const browser = await webkit.launch();
let checked = 0;
const failures = [];
try {
  const jobs = [];
  for (const lang of ['ko', 'en', 'ja', 'de']) for (const size of sizes) for (const [state, steps] of Object.entries(states)) jobs.push([lang, size, state, steps]);
  const look = async (lang, [width, height, safe, mouse], state, steps) => {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: !mouse, isMobile: !mouse, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/hud.js') return route.fulfill({ contentType: 'text/javascript', body: script });
      if (path === '/hud.css') return route.fulfill({ contentType: 'text/css', body: style });
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="ko" data-landscape="cw"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/hud.css"></head><body><script type="module" src="/hud.js"></script></body></html>' });
      return route.abort();
    });
    await page.goto('http://hud.test/');
    await page.waitForFunction(() => window.mount);
    await page.evaluate(options => window.mount(options), { safe, lang, mouse });
    for (const step of steps) await page.evaluate(name => window.act[name](), step);
    await page.waitForTimeout(60);
    const got = await page.evaluate(() => window.rects());
    const found = [...(state === '기록' || state === '중단 결산' ? [] : overlaps(got, state)), ...got.small.map(each => '작은 단추 ' + each), ...got.clipped, ...errors];
    checked++;
    const label = `${lang} ${width}×${height} 안전 ${safe.join('/')} ${state}`;
    if (found.length) failures.push([label, found]);
    if (values.shots && lang === 'ko' && (safe[2] === 20 || height < 340 || width < 700 || mouse)) {
      mkdirSync(values.shots, { recursive: true });
      await page.screenshot({ path: join(values.shots, `${width}x${height}-${state.replaceAll(' ', '-')}.png`) });
    }
    await page.close();
  };
  // 화면을 네 장씩 함께 잰다.
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await look(...jobs.shift()); }));
} finally {
  await browser.close();
}
for (const [label, found] of failures) console.log(label + '\n  ' + found.join('\n  '));
console.log(`${checked}개 화면 가운데 ${failures.length}개에서 겹치거나 잘림`);
process.exitCode = failures.length ? 1 : 0;
