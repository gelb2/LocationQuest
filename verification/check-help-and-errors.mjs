// The phone check keeps its results while the person tries the game, and copies a summary line first. FIELD-CHECK-GUIDE.md#휴대폰-점검
import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';

const [origin] = process.argv.slice(2);
const saved = { tried: {}, head: ['2026. 12. 5. 오후 8:00:00 · 앱 시험', '기기 iPhone · GPU Apple GPU · 화면 390×844 · 배율 3', 'agent'], findings: [
  ['브라우저', '정상', 'iPhone Safari'], ['카메라', '정상', '뒤쪽, 1280×720, 0.4초'], ['사진 저장', '정상', '210KB, 0.8초'],
  ['위치', '정상', '1.2초, 오차 8m, 가장 가까운 촬영 지점 광주종합터미널 0m'], ['3D 지도', '정상', '4.1초에 열림'],
  ['3D 내려오는 장면', '정상', 'p50 16.7ms · p95 17.1ms · 1170×2532 배율 3'], ['3D 지면 시점', '문제', 'p50 16.7ms · p95 33.4ms · 1170×2532 배율 3'],
  ['3D 위에서 본 시점', '정상', 'p50 16.7ms · p95 16.9ms · 1170×2532 배율 3'],
].map(([name, result, found]) => ({ name, result, found })) };
const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const browser = await launchBrowser({ headless: true });
try {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: iPhone, permissions: ['clipboard-read', 'clipboard-write'] });
  await context.addInitScript(value => localStorage.getItem('lq-check') || localStorage.setItem('lq-check', value), JSON.stringify(saved));
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/check');
  await page.getByRole('button', { name: '다시 점검' }).waitFor();
  const pick = (step, answer) => page.getByRole('group', { name: step }).getByRole('radio', { name: answer, exact: true });
  for (const [step, answer] of [['코스 열기', '됨'], ['미션 수락', '됨'], ['사진 제출', '안 됨'], ['건너뛰기', '됨'], ['촬영 지점 수락', '못 해 봄']]) await pick(step, answer).check();
  await page.goto(origin + '/');
  await page.goto(origin + '/check');
  await page.getByRole('heading', { name: '결과 · 문제 2개' }).waitFor();
  assert(await pick('사진 제출', '안 됨').isChecked() && await pick('촬영 지점 수락', '못 해 봄').isChecked());
  await page.getByRole('button', { name: '결과 복사' }).click();
  await page.getByText('결과를 복사했습니다.').waitFor();
  const lines = (await page.evaluate(() => navigator.clipboard.readText())).split('\n');
  assert.equal(lines[0], 'LocationQuest 점검 · iPhone Safari · 문제 2 · 카메라 정상 · 사진 저장 정상 · 위치 정상 오차 8m · 3D 지도 문제 p95 17.1·33.4·16.9ms · '
    + '코스 열기 됨 · 미션 수락 됨 · 사진 제출 안 됨 · 건너뛰기 됨 · 촬영 지점 수락 못 해 봄');
  assert.deepEqual([lines[2], lines[9], lines.at(-1)], [saved.head[1], '문제 · 3D 지면 시점 · p50 16.7ms · p95 33.4ms · 1170×2532 배율 3', 'agent']);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await context.close();
  assert.deepEqual(errors, []);
  console.log('휴대폰 점검은 게임에 다녀온 뒤에도 고른 답을 지키고 요약 한 줄을 먼저 복사했습니다.');
} finally {
  await browser.close();
}
