// 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
// node street.mjs near <sample.json> <출력 폴더>    표본 건물마다 카카오맵 로드뷰 공개 링크를 열어 둘레의 촬영 지점을 near.json에 적는다
// node street.mjs shoot <views.json> <출력 폴더>    정한 촬영 지점과 방향으로 열어 <건물>.png를 남긴다([{ id, panoid, pan, tilt }])
// 로그인과 키 없이 누구나 여는 화면만 쓴다. 사진은 검수 판정에만 쓰고 저장소와 배포에 넣지 않는다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const [command, list, out] = process.argv.slice(2), rows = JSON.parse(readFileSync(list, 'utf8')), items = rows.buildings ?? rows;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const file = join(out, 'near.json'), near = command === 'near' && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR' });
  let heard = [];
  page.on('response', async response => {
    if (/roadview-search\/v2\/nodes?\b/.test(response.url())) try { heard.push(await response.json()); } catch { /* 닫힌 화면의 응답 */ }
  });
  for (const item of items) {
    if (near[item.id]) continue;
    heard = [];
    try {
      await page.goto(command === 'near' ? `https://map.kakao.com/link/roadview/${item.lat},${item.lon}`
        : `https://map.kakao.com/?panoid=${item.panoid}&pan=${item.pan}&tilt=${item.tilt ?? 0}&zoom=${item.zoom ?? 0}&map_type=TYPE_MAP&map_attribute=ROADVIEW`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(command === 'near' ? 3500 : 7000);
      if (command === 'near') { near[item.id] = { url: page.url(), heard }; writeFileSync(file, JSON.stringify(near)); }
      else await page.screenshot({ path: join(out, item.id + '.png') });
      console.log(item.id, page.url().slice(0, 120), heard.length);
    } catch (error) { console.log(item.id, '열지 못함', error.message.split('\n')[0]); }
    await page.waitForTimeout(1000);
  }
} finally { await browser.close(); }
