import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { open } from './app.mjs';
const sock = readFileSync('/tmp/locationquest-sock-' + process.env.LQ_PORT, 'utf8').trim();
const sql = q => execFileSync('psql', ['-XqAt', '-h', sock, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
export function totp(secret) {
  const bits = [...secret.replace(/[^A-Z2-7]/g, '')].map(c => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2))), step = Buffer.alloc(8); step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const d = createHmac('sha1', key).update(step).digest(), o = d[19] & 15; return String((d.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
// A participant far from the place leaves a photo for review.
const v = await open({ geo: { latitude: 37.4100, longitude: 127.2600, accuracy: 6 } }), q = v.page;
await q.goto('https://preview.example/'); await q.getByRole('button', { name: '참가하기' }).first().click(); await q.waitForURL('**/runs/**');
await q.getByRole('button', { name: '미션 수락' }).click(); await q.waitForURL('**/quests/**');
await q.getByRole('button', { name: '카메라 열기' }).click(); await q.getByRole('button', { name: '사진 찍기' }).waitFor(); await q.waitForTimeout(1200); await q.getByRole('button', { name: '사진 찍기' }).click();
await q.getByRole('button', { name: '사진 제출' }).click(); await q.waitForTimeout(6000); await v.browser.close();

const name = '관리' + Date.now() % 100000, wide = process.argv[3] === 'wide', a = await open(wide ? { width: 1200, height: 800, scale: 1 } : {}), p = a.page;
await p.goto('https://preview.example/'); await p.getByRole('button', { name: '참가하기' }).first().click(); await p.waitForURL('**/runs/**');
await p.goto('https://preview.example/account'); const form = p.locator('form').filter({ has: p.getByRole('button', { name: '닉네임 등록' }) });
await form.getByLabel('닉네임').fill(name); await form.getByLabel('비밀번호').fill('review-only-12'); await form.getByRole('button').click(); await p.waitForTimeout(1500);
sql("DELETE FROM account_roles WHERE role='super_admin'"); sql(`SELECT grant_first_super_admin('${name}', '화면 확인')`);
sql(`INSERT INTO account_roles SELECT account_id, role FROM account_credentials, unnest(ARRAY['quest_editor','quest_publisher','place_admin','quest_reviewer']) role WHERE nickname='${name}' ON CONFLICT DO NOTHING`);
await p.goto('https://preview.example/admin'); await a.shot('인증 앱 등록');
const secret = await p.evaluate(() => [...document.querySelectorAll('input,code,strong,p,span')].map(e => (e.value ?? '') + ' ' + e.textContent).join(' ').replace(/(?<=[A-Z2-7]{4}) (?=[A-Z2-7]{4})/g, '').match(/[A-Z2-7]{32}/)?.[0]);
if (secret) { await p.getByRole('textbox', { name: '인증 앱 코드' }).fill(totp(secret)); await p.getByRole('button', { name: '인증 앱 등록' }).click(); await p.waitForTimeout(2000); } else console.log('no secret', (await p.locator('main').innerText()).slice(0, 400));
for (const path of ['/admin', '/admin/submissions', '/admin/places', '/admin/quests', '/admin/programs', '/admin/accounts']) { await p.goto('https://preview.example' + path); await a.shot(path); }
await p.goto('https://preview.example/admin/submissions'); const first = p.locator('main a[href^="/admin/submissions/"]').first(); if (await first.count()) { await first.click(); await p.waitForURL('**/submissions/*'); await a.shot('심사 상세'); }
await a.sheet(process.argv[2], wide ? 2 : 4, wide ? 620 : 1000); await a.browser.close();
