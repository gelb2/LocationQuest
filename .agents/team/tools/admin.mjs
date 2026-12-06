import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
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

// An operator account apart from participants (OPERATOR-SECURITY-CANON.md#최고관리자-계정): a random password through the owner's command,
// every role, then the sign-in at /admin/login and the first authenticator.
const name = 'review' + Date.now() % 100000, password = randomBytes(12).toString('base64url'), wide = process.argv[3] === 'wide';
sql(`WITH a AS (INSERT INTO accounts DEFAULT VALUES RETURNING account_id) INSERT INTO operator_accounts (account_id, username) SELECT account_id, '${name}' FROM a`);
sql(`INSERT INTO account_roles SELECT account_id, role FROM operator_accounts, unnest(ARRAY['quest_editor','quest_publisher','place_admin','quest_reviewer','super_admin']) role WHERE username='${name}'`);
execFileSync('node', ['scripts/set-operator-password.mjs', name, '--stdin'], { cwd: process.env.LQ_ROOT, input: `${password}\n${password}\n`,
  env: { ...process.env, DATABASE_URL: `postgresql://${process.env.USER}@localhost/postgres?host=${sock}` } });
const a = await open(wide ? { width: 1200, height: 800, scale: 1 } : {}), p = a.page;
await p.goto('https://preview.example/admin/login'); await p.getByLabel('아이디').fill(name); await p.getByLabel('비밀번호').fill(password);
await p.getByRole('button', { name: '로그인' }).click(); await p.getByRole('img', { name: '인증 앱 등록 QR 코드' }).waitFor(); await a.shot('인증 앱 등록');
const secret = (await p.locator('.recovery-code').textContent()).replace(/\s/g, '');
await p.getByLabel('인증 앱 코드').fill(totp(secret)); await p.getByRole('button', { name: '인증 앱 등록' }).click(); await p.waitForURL('**/admin');
for (const path of ['/admin', '/admin/submissions', '/admin/place-submissions', '/admin/places', '/admin/quests', '/admin/programs', '/admin/accounts']) { await p.goto('https://preview.example' + path); await a.shot(path); }
await p.goto('https://preview.example/admin/submissions'); const first = p.locator('main a[href^="/admin/submissions/"]').first(); if (await first.count()) { await first.click(); await p.waitForURL('**/submissions/*'); await a.shot('심사 상세'); }
await a.sheet(process.argv[2], wide ? 2 : 4, wide ? 620 : 1000); await a.browser.close();
