import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { chosen, hide, inAqua, job, plist } from '../scripts/aqua.mjs';

const mac = { skip: process.platform !== 'darwin' }, read = file => JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', file], { encoding: 'utf8' }));
const folder = t => { const place = mkdtempSync(join(tmpdir(), 'lq-aqua-')); t.after(() => rmSync(place, { recursive: true, force: true })); return place; };
/** launchd 를 흉내 낸다. 올린 파일을 읽어 거기 적힌 명령을 그대로 돌린다. */
function fake(t, { session = 'Background', screen = true, raises = true } = {}) {
  const calls = [], papers = [], jobs = new Map();
  const launchd = (what, target, file) => {
    calls.push([what, target].filter(Boolean).join(' '));
    if (what === 'managername') return { ok: true, text: session };
    if (what === 'print') return { ok: screen, text: '' };
    if (what === 'bootstrap') {
      if (!raises) return { ok: false, text: 'Bootstrap failed: 5: Input/output error' };
      const paper = read(file), [command, ...args] = paper.ProgramArguments;
      papers.push(paper);
      jobs.set(`${target}/${paper.Label}`, spawn(command, args, { cwd: paper.WorkingDirectory, env: paper.EnvironmentVariables, detached: true, stdio: 'ignore' }));
    }
    // launchd 처럼 그 일의 프로세스 묶음을 모두 끈다.
    if (what === 'bootout' && jobs.get(target)?.exitCode === null) try { process.kill(-jobs.get(target).pid, 'SIGKILL'); } catch { /* 이미 끝났다. */ }
    return { ok: true, text: '' };
  };
  return { calls, papers, jobs, given: { launchd, place: folder(t), every: 20 } };
}
/** 올린 것마다 내렸고 파일이 남지 않았다. */
function clean({ calls, papers, given }) {
  assert.deepEqual(calls.filter(call => call.startsWith('bootout')), papers.map(({ Label }) => `bootout gui/${process.getuid()}/${Label}`));
  assert.deepEqual(readdirSync(given.place), []);
}

test('환경 변수는 정한 이름과 받은 것만 넘긴다', () => {
  assert.deepEqual(chosen({ PATH: '/bin', LANG: 'ko_KR.UTF-8', GITHUB_TOKEN: 'x', HOME: '/a' }, { ONE: '1' }), { PATH: '/bin', LANG: 'ko_KR.UTF-8', ONE: '1' });
});
test('올릴 파일은 화면의 세션에서 한 번 돌고, 글자를 그대로 지킨다', mac, t => {
  const file = join(folder(t), 'job.plist'), given = { label: 'one', folder: '/f', command: '/bin/echo', args: ['<a> & "b"', "c'd", '한 글'], cwd: '/tmp', env: { PATH: '/bin:/a&b' } };
  writeFileSync(file, plist(job(given)));
  const paper = read(file);
  assert.deepEqual([paper.Label, paper.RunAtLoad, paper.LimitLoadToSessionType, paper.WorkingDirectory, paper.EnvironmentVariables], ['one', true, 'Aqua', '/tmp', given.env]);
  assert.deepEqual(paper.ProgramArguments.slice(-5), ['/f', '/bin/echo', ...given.args]);
  assert.ok(!('KeepAlive' in paper));
});
test('끝코드와 기록을 돌려주고, 이름을 돌릴 때마다 바꾸고, 내리고 치운다', mac, async t => {
  const one = fake(t);
  assert.deepEqual(await inAqua('/bin/echo', ['$HOME `x`', 'a "b"'], one.given), { code: 0, text: '$HOME `x` a "b"' });
  assert.deepEqual(await inAqua('/bin/sh', ['-c', 'echo out; echo err >&2; exit 7'], one.given), { code: 7, text: 'out\nerr' });
  assert.equal((await inAqua('/없는/명령', [], one.given)).code, 127);
  assert.equal(new Set(one.papers.map(({ Label }) => Label)).size, 3);
  clean(one);
});
test('셸에 있던 토큰은 올린 파일에도 명령에도 가지 않는다', mac, async t => {
  process.env.LQ_TEST_TOKEN = 'do-not-pass';
  t.after(() => { delete process.env.LQ_TEST_TOKEN; });
  const one = fake(t), { text } = await inAqua('/usr/bin/env', [], { ...one.given, env: { LQ_GIVEN: 'yes' } });
  assert.match(text, /^LQ_GIVEN=yes$/m);
  assert.doesNotMatch(text + JSON.stringify(one.papers), /do-not-pass/);
});
test('시간을 넘기면 멈추고, 내리고 치운다', mac, async t => {
  const one = fake(t);
  await assert.rejects(inAqua('/bin/sleep', ['30'], { ...one.given, seconds: .3 }), /안에 끝나지 않아/);
  clean(one);
  const [child] = one.jobs.values();
  if (child.exitCode === null && child.signalCode === null) await once(child, 'exit');
  assert.equal(child.signalCode, 'SIGKILL');
});
test('끝코드를 남기지 않고 꺼진 명령은 실패다', mac, async t => {
  const one = fake(t);
  await assert.rejects(inAqua('/bin/sh', ['-c', 'echo 여기까지; kill -9 $PPID; sleep 1'], one.given), /끝코드를 남기지 않고 꺼졌습니다\.\n여기까지/);
  clean(one);
});
test('올리지 못하면 까닭을 알리고 치운다', mac, async t => {
  const one = fake(t, { raises: false });
  await assert.rejects(inAqua('/bin/echo', [], one.given), /올리지 못했습니다.*Input\/output error/);
  assert.equal(one.calls.filter(call => call.startsWith('bootout')).length, 1);
  assert.deepEqual(readdirSync(one.given.place), []);
});
test('로그인한 화면이 없으면 아무것도 올리지 않고 멈춘다', async t => {
  const one = fake(t, { screen: false });
  await assert.rejects(inAqua('/bin/echo', [], one.given), /로그인한 세션이 없습니다/);
  assert.deepEqual([one.calls.length, readdirSync(one.given.place)], [2, []]);
});
test('이미 화면의 세션이면 올리지 않고 바로 돌린다', async t => {
  const one = fake(t, { session: 'Aqua' });
  assert.deepEqual(await inAqua('/bin/sh', ['-c', 'echo 바로; exit 3'], one.given), { code: 3, text: '바로' });
  assert.deepEqual(one.calls, ['managername']);
});
test('강제로 꺼진 대본이 남긴 일만 내리고, 도는 대본의 것은 둔다', mac, async t => {
  const one = fake(t), gone = spawn(process.execPath, ['-e', '']), { pid } = gone, dead = `${pid}-0123abcd`, live = `${process.pid}-0123abcd`;
  await once(gone, 'exit');
  for (const name of [dead, live]) mkdirSync(join(one.given.place, name));
  await inAqua('/bin/echo', [], one.given);
  assert.deepEqual(readdirSync(one.given.place), [live]);
  assert.match(one.calls.find(call => call.startsWith('bootout')), new RegExp(dead + '$'));
});
test('Ctrl-C 로 끊어도 내리고 치운다', mac, async t => {
  const place = folder(t), calls = join(folder(t), 'calls'), code = `
    import { appendFileSync } from 'node:fs';
    import { inAqua } from ${JSON.stringify(new URL('../scripts/aqua.mjs', import.meta.url).href)};
    const launchd = (...args) => { appendFileSync(${JSON.stringify(calls)}, args[0] + '\\n'); return { ok: true, text: 'Background' }; };
    await inAqua('/bin/echo', [], { launchd, place: ${JSON.stringify(place)}, every: 20 });`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: 'inherit' }), told = () => existsSync(calls) ? readFileSync(calls, 'utf8') : '';
  for (let i = 0; i < 200 && !told().includes('bootstrap'); i++) await sleep(50);
  assert.equal(readdirSync(place).length, 1);
  child.kill('SIGINT');
  assert.deepEqual(await once(child, 'exit'), [130, null]);
  assert.match(told(), /bootstrap\nbootout\n$/);
  assert.deepEqual(readdirSync(place), []);
});
test('인증서와 팀, 기기는 가리고 나머지 글은 둔다', () => {
  assert.equal(hide('Signing Identity: "Apple Development: Gildong Hong (AB12CD34EF)"'), 'Signing Identity: "Apple Development: (가림)"');
  assert.equal(hide('Developer ID Application: Hong Studio (TEAMTEAMTE)', ['TEAMTEAMTE']), 'Developer ID Application: (가림)');
  assert.equal(hide(`codesign --force --sign ${'0a'.repeat(20)} --timestamp`), 'codesign --force --sign (가림) --timestamp');
  assert.equal(hide(`No Account for Team "TEAMTEAMTE". Device "Gil's iPhone" isn't registered (id 00001234-000A1B2C3D4E5F60)`), `No Account for Team "(가림)". Device "(가림)" isn't registered (id (가림))`);
  assert.equal(hide('TeamIdentifier=AB12CD34EF, TEAMTEAMTE.studio', ['TEAMTEAMTE']), 'TeamIdentifier=(가림), (가림).studio');
  const plain = "** BUILD FAILED ** error: Undefined symbol _main in SeoulBreach.app 1.0.71 (arm64)";
  assert.equal(hide(plain, [undefined, '']), plain);
});
