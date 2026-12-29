// 정본: [전투 화면 배치](../design/BATTLE-CANON.md#카메라와-화면)
// 전투 HUD의 실제 마크업과 CSS를 3D 없이 창 없는 WebKit에 올리고 겹치는 사각형을 잰다. GPU를 쓰지 않는다.
// 사용: node verification/check-battle-layout.mjs [--root 저장소] [--shots 폴더] [--only 667x375,844x390] [--states 멈춤,수치 칸] [--tongues ko,de]
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { webkit } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({ options: { root: { type: 'string', default: resolve(here, '..') }, shots: { type: 'string' }, only: { type: 'string' }, states: { type: 'string' }, tongues: { type: 'string' }, cover: { type: 'boolean' } } });
const out = mkdtempSync(join(tmpdir(), 'lq-hud-'));
const entry = resolve(here, 'battle-layout/entry.js');
// 큰 지도는 전차의 자리와 방향만 읽는다. 전차 모형은 그래픽 칩을 부르므로 그 두 값만 넣는다.
const noTank = { name: 'no-tank', enforce: 'pre', resolveId: id => id.endsWith('/tank/hull.js') ? '\0tank' : undefined,
  load: id => id === '\0tank' ? 'export const tankRoot = { position: { x: -4200, z: 0 }, rotation: { y: .7 } };' : undefined };
// 화면에서 나가기를 눌렀을 때도 시험판의 결산을 연다.
const pauseExit = {
  name: 'pause-exit', enforce: 'pre',
  transform(source, id) {
    if (id !== entry) return;
    const commandEnd = '}, archive.open, noop);';
    if (source.split(commandEnd).length !== 2) throw new Error('멈춤 화면의 나가기 연결을 찾지 못함');
    return source.replace(commandEnd, '}, archive.open, noop, exit => window.act.leave(exit));');
  },
};
await build({
  root: resolve(values.root, 'game-map'), configFile: false, logLevel: 'error', plugins: [noTank, pauseExit],
  resolve: { alias: { '@repo': resolve(values.root) } },
  build: { outDir: out, emptyOutDir: true, minify: false, cssCodeSplit: false, modulePreload: false, copyPublicDir: false,
    lib: { entry, formats: ['es'], fileName: 'hud' },
    rollupOptions: { output: { inlineDynamicImports: true } } },
});
const files = readdirSync(out);
const script = readFileSync(join(out, files.find(name => /\.m?js$/.test(name))));
const style = readFileSync(join(out, files.find(name => name.endsWith('.css'))));
rmSync(out, { recursive: true });

// [너비, 높이, [왼쪽, 오른쪽, 아래 안전 영역], 마우스로 하는 데스크톱]
const only = values.only?.split(','), picked = values.states?.split(',');
const shortMousePause = '낮은 마우스 멈춤';
const sizes = [
  [912, 420, [68, 68, 20]], [912, 420, [0, 0, 0]], [844, 390, [59, 59, 20]], [844, 390, [0, 0, 0]], [740, 360, [0, 0, 0]], [740, 360, [59, 59, 20]],
  [667, 375, [0, 0, 0]], [1920, 1080, [0, 0, 0]], [912, 310, [68, 68, 20]], [912, 310, [0, 0, 0]], [755, 297, [0, 0, 0]], [746, 420, [0, 0, 0]],
  [915, 412, [68, 68, 20]], [915, 412, [0, 0, 0]], [1180, 820, [0, 0, 20]], [1366, 1024, [0, 0, 20]],
  [1280, 720, [0, 0, 0], true], [1440, 900, [0, 0, 0], true], [1920, 1080, [0, 0, 0], true],
].filter(([width, height]) => !only || only.includes(width + 'x' + height));
const states = {
  '재생기 닫힘': ['ticker', 'log', 'bubble'],
  // 운영 화면에서 저장되는 가장 긴 티커·로그·말풍선 제목.
  '가장 긴 글': ['longTicker', 'longLog', 'longTalk'],
  '가장 긴 글과 재생기': ['longTicker', 'longLog', 'player', 'longTalk'],
  '가장 긴 글과 시계': ['longTicker', 'longLog', 'time', 'longTalk'],
  // 네 줄을 넘는 티커는 여러 장으로 나뉜다.
  '긴 티커 나누기': ['tickerPages'],
  // 나뉜 티커의 장마다 말풍선과 표적 글자가 겹치지 않는다.
  '나뉜 티커와 표적': ['log', 'splitTicker', 'bubble'],
  '재생기 열림': ['ticker', 'log', 'player', 'bubble'],
  '곡 목록': ['ticker', 'log', 'player', 'list'],
  '가득 찬 로그': ['ticker', 'fullLog'],
  '가득 찬 로그와 곡 목록': ['ticker', 'fullLog', 'player', 'list'],
  '주소 칸': ['ticker', 'log', 'player', 'list', 'address'],
  '영상 칸': ['ticker', 'log', 'player', 'video', 'bubble'],
  '영상 곡 목록': ['ticker', 'log', 'player', 'video', 'list'],
  '시계': ['ticker', 'log', 'time', 'bubble'],
  '재생기 뒤 시계': ['ticker', 'log', 'player', 'time'],
  '명령': ['log', 'player', 'command'],
  '포탑별 목록': ['log', 'turrets'],
  '멈춤': ['ticker', 'log', 'player', 'pause'],
  // 기록 화면은 전투를 덮고 연다. 누르는 자리와 본문 높이를 잰다.
  '기록': ['records'],
  '기록 닫기': ['ticker', 'log', 'records', 'closeRecords'],
  // 도구 단추를 펴고 접는다. 접힌 것은 위의 모든 상태다.
  '도구 펼침': ['ticker', 'log', 'tools', 'bubble'],
  '도구 접힘': ['ticker', 'log', 'tools', 'tools', 'bubble'],
  '펼침 재생기': ['ticker', 'log', 'tools', 'player'],
  '펼침 곡 목록': ['ticker', 'log', 'tools', 'player', 'list', 'bubble'],
  '재생기 뒤 펼침': ['ticker', 'log', 'player', 'tools', 'bubble'],
  '펼침 시계': ['ticker', 'log', 'tools', 'time', 'bubble'],
  '펼침 옮긴 시계': ['ticker', 'log', 'tools', 'drag:fire', 'bubble'],
  '펼침 도착 결산': ['ticker', 'log', 'tools', 'bubble', 'arrival'],
  // Breach 글자의 단계. 위의 다른 상태는 100%다.
  // FPS 표시를 켠 화면. 다른 상태는 끈 화면이다.
  '수치 칸': ['ticker', 'log', 'meter', 'bubble'],
  '수치 칸 펼침': ['ticker', 'log', 'meter', 'tools', 'bubble'],
  '수치 칸 시계': ['ticker', 'log', 'meter', 'time', 'bubble'],
  '수치 칸 재생기': ['ticker', 'log', 'meter', 'player', 'bubble'],
  '수치 칸 멈춤': ['ticker', 'log', 'meter', 'pause'],
  '수치 칸 결산': ['ticker', 'log', 'meter', 'bubble', 'arrival'],
  'Breach 타이핑': ['ticker', 'log', 'typing', 'bubble'],
  'Breach 점': ['ticker', 'log', 'tools', 'dots', 'bubble'],
  'Breach 충전 중': ['ticker', 'log', 'recharging', 'bubble'],
  // 신의 지팡이의 떨어뜨릴 곳을 고르는 동안. 큰 글씨가 무전·로그·단추와 겹치지 않아야 한다.
  '낙하지점 안내': ['ticker', 'log', 'tools', 'aim'],
  // 신림동 도착의 결산 판은 전투를 멈추지 않는다. 읽고 누르는 조작과 겹치지 않아야 한다.
  '도착 결산': ['ticker', 'log', 'bubble', 'arrival'],
  // 멈춤 화면의 나가기 셋이 부르는 결산. 멈춤 화면을 덮고 뜬다.
  '자유모드 결산': ['ticker', 'log', 'pause', 'leave:explore'],
  '재출격 결산': ['ticker', 'log', 'pause', 'leave:resortie'],
  '메인화면 결산': ['ticker', 'log', 'pause', 'leave:home'],
  '나가기 실패 결산': ['ticker', 'log', 'pause', 'leave:explore', 'missed'],
  // 시계를 끌어 놓는다. 조작과 글이 있는 자리에 놓아도 빈자리에 앉아야 한다. 글이 뜨기 전에 옮긴 것도 본다.
  '먼저 옮긴 시계': ['drag:top', 'ticker', 'log', 'bubble'],
  '옮긴 시계 스틱': ['ticker', 'log', 'drag:stick', 'bubble'],
  '옮긴 시계 발사': ['ticker', 'log', 'drag:fire', 'bubble'],
  '옮긴 시계 지도': ['ticker', 'log', 'drag:map', 'bubble'],
  '옮긴 뒤 펴기': ['ticker', 'log', 'drag:corner', 'time', 'bubble'],
  '펴서 옮김': ['ticker', 'log', 'time', 'drag:middle', 'bubble'],
  '펴서 발사': ['ticker', 'log', 'time', 'drag:fire', 'bubble'],
  '옮긴 뒤 재생기': ['ticker', 'log', 'drag:middle', 'player', 'bubble'],
  '옮긴 뒤 명령': ['log', 'drag:middle', 'command'],
  '옮긴 뒤 멈춤': ['ticker', 'log', 'drag:middle', 'pause'],
  // 전투를 덮고 여는 세 판. 판 안의 글과 단추만 잰다.
  '작전 지도': ['operation'],
  '작전 지도 짧은 길': ['operation', 'short'],
  '작전 지도 긴 길': ['operation', 'long'],
  '작전 지도 직접 짜기': ['operation', 'custom'],
  // 점 밖 14px 을 눌러도 가장 가까운 점이 출발점이 된다.
  '작전 지도 누르기': ['operation', 'tapPins'],
  '작전 지도 언어': ['operation', 'languages'],
  '작전 지도 이어서': ['operation', 'saved'],
  '작전 지도 만든 코스': ['ownCourses', 'operation'],
  '작전 지도 마지막 코스': ['ownCourses', 'operation', 'lastCourse'],
  '작전 지도의 무장고': ['operation', 'armoryTab'],
  '무장고': ['armory', 'heavy'],
  '큰 지도': ['largeMap'],
  '큰 지도 만든 코스': ['ownCourses', 'largeMap'],
};
const sheets = new Set(['작전 지도', '작전 지도 언어', '작전 지도 짧은 길', '작전 지도 긴 길', '작전 지도 직접 짜기', '작전 지도 누르기', '작전 지도 이어서', '작전 지도 만든 코스', '작전 지도 마지막 코스', '작전 지도의 무장고', '무장고', '큰 지도', '큰 지도 만든 코스']);
// 끌어 놓을 자리. 앞의 것이 화면에 없으면 화면의 비율 자리를 쓴다.
const targets = {
  top: [null, .5, .02], stick: ['#stick-zone', .15, .85], fire: ['[data-touch=main]', .9, .85],
  map: ['#battle-map', .92, .25], corner: [null, .02, .02], middle: [null, .5, .55],
};
const beside = new Set(['재생기 닫힘', '시계', '도구 접힘', '수치 칸', '펴서 옮김', '펴서 발사', '옮긴 뒤 펴기']);
/** 접힌 시계는 그대로, 편 시계는 꼭지를 잡고 끈다. `shot` 은 끄는 중에 부른다. */
async function dragClock(page, to, shot) {
  const [selector, x, y] = targets[to];
  const [from, at] = await page.evaluate(([selector, x, y]) => {
    const middle = element => { const box = element.getBoundingClientRect(); return box.width > 0 ? [box.x + box.width / 2, box.y + box.height / 2] : undefined; };
    const key = document.querySelector('#timeline .time-key');
    const target = selector && document.querySelector(selector);
    return [middle(key) ?? middle(document.querySelector('#timeline .time-play')), (target && middle(target)) || [innerWidth * x, innerHeight * y]];
  }, [selector, x, y]);
  await shot?.('전');
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...at, { steps: 6 });
  // 끄는 시계는 지나는 조작에 가리지 않는다.
  const under = await page.evaluate(() => {
    const watch = document.querySelector('#timeline'), handle = watch.querySelector('.time-key').getBoundingClientRect().width ? '.time-key' : '.time-play';
    const box = watch.querySelector(handle).getBoundingClientRect(), hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return watch.contains(hit) ? '' : hit.id || String(hit.className) || hit.tagName;
  });
  await shot?.('끄는중');
  await page.mouse.up();
  await page.waitForTimeout(60);
  await shot?.('놓은뒤');
  return under;
}
const menu = name => name.startsWith('menu-');
function overlaps({ out: boxes, ticker }, state, phone) {
  const found = [], names = Object.keys(boxes);
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = names[i], b = names[j], p = boxes[a], q = boxes[b];
    // 스틱의 손가락 자리에는 누르는 것을 두지 않는다. 글과 말풍선은 손가락을 받지 않아 그 위에 뜬다.
    if ([a, b].includes('stickZone') && !['player', 'timePanel', 'timeKey', 'musicKey', 'pause', 'map', 'breach-tool'].includes(a === 'stickZone' ? b : a) && !(a.startsWith('fire-') || b.startsWith('fire-'))) continue;
    // 무전과 말풍선이 모두 길어 판 위에 자리가 남지 않으면 판이 말풍선 아래쪽을 덮는다.
    if (a === 'player' && b === 'bubble' && (boxes.ticker?.b ?? 0) + q.h + 20 > p.y) continue;
    // 말풍선은 음악·시각·기록 단추 위를 지난다. 글과 판, 타격·발사 단추와는 겹치지 않는다.
    if ((a === 'bubble' || b === 'bubble') && ![a, b].some(name => name.startsWith('breach-') || name.startsWith('fire-')) && !['ticker', 'log', 'map', 'cam', 'player', 'timePanel'].includes(a === 'bubble' ? b : a)) continue;
    // 명령·멈춤 메뉴는 어둡게 깐 조작판 위에 뜬다. 메뉴끼리, 그리고 읽고 누르는 것과 본다.
    if ((menu(a) || menu(b)) && [a, b].some(name => name === 'stick' || name.startsWith('fire-') || name === 'log')) continue;

    if (a === 'ticker' && b.startsWith('fire-')) { if (ticker.some(line => Math.min(line.r, q.r) - Math.max(line.x, q.x) > .5 && Math.min(line.b, q.b) - Math.max(line.y, q.y) > .5)) found.push(`${a}↔${b}`); continue; }
    const x = Math.min(p.r, q.r) - Math.max(p.x, q.x), y = Math.min(p.b, q.b) - Math.max(p.y, q.y);
    if (x > .5 && y > .5) found.push(`${a}↔${b} ${Math.round(x)}×${Math.round(y)}`);
  }
  return found;
}

async function checkShortMouseExit(page) {
  const { point, found } = await page.evaluate(() => {
    const pause = document.querySelector('#battle-command[data-paused]:not([hidden])');
    const down = pause?.querySelector('.command-cell[data-direction=down]');
    const options = pause?.querySelector('.command-options');
    const exits = pause?.querySelector('.command-exits');
    const home = exits?.querySelector('[data-exit=home]');
    if (![down, options, exits, home].every(node => node?.checkVisibility())) return { found: ['멈춤 화면에 방향 칸과 아래 두 줄이 보이지 않음'] };

    const found = [];
    const buttons = [...pause.querySelectorAll('button')].filter(button => button.checkVisibility());
    for (const button of buttons) {
      const name = button.textContent.trim() || button.className;
      const { left, top, right, bottom, width, height } = button.getBoundingClientRect();
      if (left < -.5 || top < -.5 || right > innerWidth + .5 || bottom > innerHeight + .5) {
        found.push(`${name} 단추가 화면 밖으로 잘림`);
      } else if (!button.contains(document.elementFromPoint(left + width / 2, top + height / 2))) {
        found.push(`${name} 단추의 누르는 자리가 가려짐`);
      }
    }
    const downBox = down.getBoundingClientRect(), optionsBox = options.getBoundingClientRect(), exitsBox = exits.getBoundingClientRect();
    if (downBox.bottom > optionsBox.top + .5 || optionsBox.bottom > exitsBox.top + .5) found.push('방향 칸과 언어·무장고·나가기 줄이 겹치거나 순서가 바뀜');
    const box = home.getBoundingClientRect();
    return { point: [box.left + box.width / 2, box.top + box.height / 2], found };
  });
  if (found.length) return found;

  await page.mouse.click(...point);
  try {
    await page.waitForSelector('#battle-debrief[open][data-modal] .debrief-go[data-say="메인화면으로 나가기"]', { timeout: 2000 });
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    found.push('나가기 단추를 눌러도 메인화면 결산이 열리지 않음');
  }
  return found;
}

// 844×390에서 독일어 도시 복구 단추가 설정 단추의 오른쪽 13px를 덮었다.
async function checkTouchSettings(page, boxes, lang) {
  const left = boxes['menu-left'], settings = boxes['menu-sound'], right = boxes['menu-right'];
  if (!left || !settings || !right) return ['열람 기록·설정·도시 복구 단추가 보이지 않음'];
  const y = settings.y + settings.h / 2;
  if (left.r > settings.x || settings.r > right.x || [left, right].some(box => y < box.y || y > box.b)) {
    return ['열람 기록·설정·도시 복구 단추가 나란히 놓이지 않음'];
  }
  const button = page.locator('#battle-command[data-paused] .command-sound:not(.command-fps)');
  if (lang === 'de' && (await button.textContent()).trim() !== 'Einstellungen') return ['독일어 설정 단추의 글자가 다름'];
  await page.touchscreen.tap(settings.r - 6, y);
  try {
    await page.waitForSelector('#map-sound[open]', { timeout: 2000 });
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    return ['설정 단추의 오른쪽을 눌러도 설정이 열리지 않음'];
  }
  return [];
}

const browser = await webkit.launch();
let checked = 0;
const failures = [];
try {
  const jobs = [];
  for (const lang of values.tongues?.split(',') ?? ['ko', 'en', 'ja', 'de']) {
    for (const size of sizes) for (const [state, steps] of Object.entries(states)) {
      if (!picked || picked.includes(state)) jobs.push([lang, size, state, steps]);
    }
    if ((!only || only.includes('844x390')) && (!picked || picked.includes(shortMousePause))) {
      jobs.push([lang, [844, 390, [0, 0, 0], true], shortMousePause, states['수치 칸 멈춤']]);
    }
  }
  const open = async ([width, height], safe, mouse, errors) => {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: !mouse, isMobile: !mouse, reducedMotion: 'reduce' });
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
    return page;
  };
  const look = async (lang, [width, height, safe, mouse], state, steps) => {
    const errors = [];
    const page = await open([width, height], safe, mouse, errors);
    await page.evaluate(options => window.mount(options), { safe, lang, mouse, steps });
    // 게임은 마우스로 조작해도 짧은 변이 600px 미만이면 휴대폰 크기로 표시한다.
    if (state === shortMousePause) await page.evaluate(() => { document.body.dataset.device = 'phone'; });
    const shoot = values.shots && lang === 'ko' && state === '옮긴 시계 발사' && ((mkdirSync(values.shots, { recursive: true }), true))
      ? when => page.screenshot({ path: join(values.shots, `${width}x${height}-${safe.join('.')}-끌기-${when}.png`) }) : undefined;
    const covered = [];
    for (const step of steps) {
      if (step.startsWith('drag:')) { const under = await dragClock(page, step.slice(5), shoot); if (under) covered.push('끄는 시계를 ' + under + ' 이(가) 덮음'); }
      else if (step === 'tapPins') {
        if (mouse) continue;
        for (const { name, x, y } of await page.evaluate(() => window.act.pinTaps())) {
          await page.touchscreen.tap(x, y);
          await page.waitForTimeout(40);
          const got = await page.evaluate(() => document.querySelector('.operation-pins [aria-pressed=true]')?.dataset.place);
          if (got !== name) covered.push(`${name} 점 옆 14px 을 눌렀는데 ${got} 이(가) 골라짐`);
        }
      }
      else if (step === 'languages') {
        // 네 줄이 목록과 화면 안에 다 보이고, 그 자리를 누르면 그 언어로 바뀐다.
        for (const [row, tongue] of ['en', 'ja', 'de', 'ko', lang].entries()) {
          const press = async at => { if (mouse) await page.mouse.click(at.x, at.y); else await page.touchscreen.tap(at.x, at.y); await page.waitForTimeout(80); };
          await press(await page.evaluate(() => { const box = document.querySelector('.operation-language .pick-now').getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; }));
          const seen = await page.evaluate(tongue => {
            const list = document.querySelector('.operation-language .pick-rows'), port = list.getBoundingClientRect(), wrong = [];
            let at;
            for (const line of list.children) {
              const box = line.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2, top = document.elementFromPoint(x, y);
              if (box.top < port.top - .5 || box.bottom > port.bottom + .5 || box.bottom > innerHeight || box.right > innerWidth) wrong.push(`언어 목록의 ${line.textContent} 줄이 가려짐 (목록 ${Math.round(port.height)}px, 내용 ${list.scrollHeight}px)`);
              if (top !== line) wrong.push(`언어 목록의 ${line.textContent} 줄 자리를 ${top ? top.className || top.textContent.trim().slice(0, 20) || top.tagName : '화면 밖'} 이(가) 덮음`);
              if (line.lang === tongue) at = { x, y };
            }
            return { at, wrong, count: list.children.length };
          }, tongue);
          if (row === 0) covered.push(...seen.wrong);
          if (seen.count !== 4 || !seen.at) { covered.push('언어 목록의 줄이 넷이 아님'); break; }
          await press(seen.at);
          const got = await page.evaluate(() => ({ '짧은 길': 'ko', 'Short route': 'en', '短いルート': 'ja', 'Kurze Route': 'de' })[document.querySelector('[data-plan=short] b').textContent]);
          if (got !== tongue) { covered.push(`언어 목록에서 ${tongue} 자리를 눌렀는데 ${got} 임`); await page.keyboard.press('Escape'); await page.evaluate(() => document.querySelector('.operation-language').open(false)); }
        }
      }
      else await page.evaluate(([name, given]) => window.act[name](given), step.split(':'));
    }
    await page.waitForTimeout(60);
    if (state === shortMousePause) covered.push(...await checkShortMouseExit(page));
    const got = sheets.has(state) || state === shortMousePause ? undefined : await page.evaluate(() => window.rects());
    const found = [...covered, ...errors];
    if (sheets.has(state)) found.push(...await page.evaluate(() => window.sheet()));
    if (got) {
      if (state !== '기록' && !steps.some(step => step.startsWith('leave:'))) found.push(...overlaps(got, state));
      found.push(...got.small.map(each => '작은 단추 ' + each), ...got.clipped);
    }
    if (state === '나뉜 티커와 표적') {
      const { drawn, pages, wrong } = await page.evaluate(() => window.targetWords(window.act.page));
      if (values.cover) console.log(JSON.stringify([lang, `${width}x${height}/${safe}`, state, { drawn, pages, wrong }]));
      if (!drawn) found.push('표적 글자를 그리지 못함');
      for (const [what, { count }] of Object.entries(wrong)) found.push(`겹침 ${count}번: ${what}`);
    }
    // 휴대폰에서는 가장 긴 말풍선도 전차의 3분의 1을 넘게 덮지 않고, 무전이 바뀌어도 제자리에 있어야 한다. 타격 단추나 플레이어를 편 화면은 옆자리가 없다.
    if (!mouse && Math.min(width, height) < 600 && beside.has(state)) {
      const { most, jumps, ...where } = await page.evaluate(() => window.tankCover());
      if (values.cover) console.log(JSON.stringify([lang, `${width}x${height}/${safe}`, state, { most, jumps, ...where }]));
      if (most > 33) found.push(`말풍선이 전차의 ${most}%를 덮음`);
      if (jumps) found.push(`무전이 바뀔 때 말풍선이 ${jumps}번 옮겨 감`);
    }
    if (values.shots && (values.tongues || lang === 'ko') && (values.only || safe[2] === 20 || height < 340 || width < 700 || width === 746 || mouse)) {
      mkdirSync(values.shots, { recursive: true });
      await page.screenshot({ path: join(values.shots, `${width}x${height}-${state.replaceAll(' ', '-')}${lang === 'ko' ? '' : '-' + lang}.png`) });
    }
    if (!mouse && width === 844 && height === 390 && (state === '멈춤' || state === '수치 칸 멈춤')) {
      const before = errors.length;
      found.push(...await checkTouchSettings(page, got.out, lang), ...errors.slice(before));
    }
    checked++;
    const label = `${lang} ${width}×${height} 안전 ${safe.join('/')} ${state}`;
    if (found.length) failures.push([label, found]);
    await page.close();
  };
  // 화면을 네 장씩 함께 잰다.
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) {
    const [lang, size, state, steps] = jobs.shift();
    // 한 화면이 열리지 않아도 나머지를 잰다. 열리지 않은 화면은 실패로 센다.
    await look(lang, size, state, steps).catch(error => { checked++; failures.push([`${lang} ${size[0]}×${size[1]} ${state}`, ['열지 못함: ' + error.message.split('\n')[0]]]); });
  } }));
  // 세로로 든 휴대폰은 화면을 돌려 그린다. 손가락이 간 쪽으로 시계가 가고, 기본 자리 가까이에 놓으면 돌아가야 한다.
  if (!only || only.includes('390x844')) {
    const page = await open([390, 844], [0, 0, 0], false, []);
    await page.evaluate(options => window.mount(options), { safe: [0, 0, 0], lang: 'ko', mouse: false });
    const middle = () => page.evaluate(() => { const box = document.querySelector('#timeline').getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; });
    const pull = async (from, dx, dy) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] + dx, from[1] + dy, { steps: 6 }); };
    const home = await middle();
    await pull(home, -120, 150);
    const held = await middle();
    await page.mouse.up();
    await page.waitForTimeout(60);
    if (values.shots) { mkdirSync(values.shots, { recursive: true }); await page.screenshot({ path: join(values.shots, '390x844-세로-놓은뒤.png') }); }
    const far = Math.hypot(held[0] - home[0] + 120, held[1] - home[1] - 150);
    const dropped = await middle();
    await pull(dropped, home[0] - dropped[0] + 10, home[1] - dropped[1] - 10);
    await page.mouse.up();
    await page.waitForTimeout(60);
    const back = await middle(), stored = await page.evaluate(() => localStorage.getItem('lq-battle-clock-position'));
    checked++;
    if (far > 2 || Math.hypot(back[0] - home[0], back[1] - home[1]) > 1 || stored !== null) failures.push(['세로로 든 휴대폰 390×844 끌기', [`손가락과 ${Math.round(far)}px 어긋남, 되돌림 ${back.map(Math.round)} / ${home.map(Math.round)}, 저장값 ${stored}`]]);
    await page.close();
  }
} finally {
  await browser.close();
}
for (const [label, found] of failures) console.log(label + '\n  ' + found.join('\n  '));
console.log(`${checked}개 화면 가운데 ${failures.length}개에서 겹치거나 잘림`);
process.exitCode = failures.length ? 1 : 0;
