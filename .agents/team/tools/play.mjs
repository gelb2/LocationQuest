import { open } from './app.mjs';
const a = await open({ geo: { latitude: 37.408807, longitude: 127.261098, accuracy: 6 } }), p = a.page;
await p.goto('https://preview.example/'); await p.getByRole('button', { name: '참가하기' }).first().click(); await p.waitForURL('**/runs/**');
await p.getByRole('button', { name: '미션 수락' }).click(); await p.waitForURL('**/quests/**');
await p.getByRole('button', { name: '카메라 열기' }).click(); await p.getByRole('button', { name: '사진 찍기' }).waitFor(); await p.waitForTimeout(1500); await a.shot('촬영');
await p.getByRole('button', { name: '사진 찍기' }).click(); await p.getByRole('button', { name: '사진 제출' }).waitFor(); await a.shot('미리보기');
await p.getByRole('button', { name: '사진 제출' }).click(); await p.waitForTimeout(800); await a.shot('접수');
await p.waitForTimeout(14000); await a.shot('판정');
const claim = p.getByRole('button', { name: '시험 보상 받기' }); if (await claim.count()) { await claim.click(); await a.shot('보상'); }
await p.goto('https://preview.example/'); await a.shot('홈');
await p.goto('https://preview.example/account'); await a.shot('계정');
await p.goto('https://preview.example/places/report'); await a.shot('제보');
await a.sheet(process.argv[2]); await a.browser.close();
