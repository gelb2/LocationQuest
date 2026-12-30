import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { simulator, copyCode } from '../scripts/device.mjs';
import { options, processes } from '../scripts/local.mjs';
import { command, record } from '../scripts/trace.mjs';

test('시뮬레이터는 이름이 같으면 가장 새 iOS 의 것을 고르고, 기기 이름은 그대로 둔다', () => {
  const list = () => ({ 'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [{ name: 'iPad (A16)', udid: 'old' }], 'com.apple.CoreSimulator.SimRuntime.iOS-27-3': [{ name: 'iPad (A16)', udid: 'new' }] });
  assert.equal(simulator('sim:iPad (A16)', list), 'new');
  assert.equal(simulator('iphone', list), undefined);
  assert.throws(() => simulator('sim:없음', list), /없는 시뮬레이터/);
});

test('앱이 말한 줄에서 프로세스 번호를 읽어, 맥에서는 그 프로세스에 붙고 실기기에서는 모두 기록한다', () => {
  const ids = processes('[프로세스] 3.2 app=11 gpu=33 web=22');
  assert.deepEqual(ids, { app: 11, gpu: 33, web: 22 });
  assert.deepEqual(command({ kind: 'cpu', of: 'gpu', seconds: 40, out: 'a.trace', ids }).slice(-2), ['--attach', '33']);
  assert.deepEqual(command({ kind: 'cpu', of: 'gpu', seconds: 40, out: 'a.trace', sim: 'SIM-1', ids }).slice(-4), ['--device', 'SIM-1', '--attach', '33']);
  assert.ok(command({ kind: 'cpu', seconds: 40, out: 'a.trace', target: 'x', ids }).includes('--all-processes'));
  assert.deepEqual(command({ kind: 'memory', seconds: 40, out: 'a.trace', ids }).slice(-2), ['--attach', '22']);
});

test('`--이름=값` 과 나머지 인자를 나눈다', () => {
  const { value, plain } = options(['iphone', '--order=a,b', '--drive']);
  assert.deepEqual([value('order'), value('drive'), value('rest', 60), plain], ['a,b', '1', 60, ['iphone']]);
});

test('실기기 코드 전송은 시험판 web에 합치고 다른 판과 문서를 지우지 않는다', () => {
  const args = copyCode('phone', 'generated/web');
  const value = name => args[args.indexOf(name) + 1];
  assert.equal(value('--domain-type'), 'appDataContainer');
  assert.match(value('--domain-identifier'), /\.validation$/);
  assert.equal(value('--source'), 'generated/web');
  assert.equal(value('--destination'), 'Documents/web');
  assert.equal(value('--remove-existing-content'), 'false');
  assert.equal(args.filter(arg => arg === '--remove-existing-content' || arg === '-r').length, 1);
});

test('record 는 spawn error(ENOENT), open() 조기 실패 시 고아 프로세스 종료, open() 이후 멈춘 추적기 강제 종료를 처리한다', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'trace-rec-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const prevExitCode = process.exitCode;
  t.after(() => { process.exitCode = prevExitCode; });
  const valueOf = overrides => (key, usual) => ({ build: 'now', kind: 'cpu', of: 'gpu', seconds: 1, folder, ...overrides })[key] ?? usual;
  const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

  // 1. spawn error (ENOENT) 시 hanging/unhandled error 없이 undefined 로 종료하고 오류 내용을 로그에 남긴다
  const missingOut = await record('mac', valueOf({ label: 'enoent' }), {}, async (_name, _given, { hear }) => {
    hear('[프로세스] 1.0 app=1 gpu=33 web=22');
    hear('[구간] 바퀴');
    return {};
  }, { spawnTrace: () => spawn('nonexistent-xctrace-binary-test', [], { stdio: ['ignore', 'pipe', 'pipe'] }) });
  assert.equal(missingOut, undefined);
  assert.match(readFileSync(join(folder, 'mac-enoent.trace.txt'), 'utf8'), /ENOENT/);
  assert.equal(existsSync(join(folder, 'mac-enoent.trace')), false);

  // 2. tracing 시작 뒤 open() 이 조기 실패해도 고아 프로세스를 남기지 않고 종료한다
  let earlyPid;
  await assert.rejects(record('mac', valueOf({ label: 'early' }), {}, async (_name, _given, { hear }) => {
    hear('[프로세스] 1.0 app=1 gpu=33 web=22');
    hear('[구간] 바퀴');
    mkdirSync(join(folder, 'mac-early.trace'), { recursive: true });
    throw new Error('앱 조기 종료');
  }, {
    spawnTrace: () => {
      const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: ['ignore', 'pipe', 'pipe'] });
      earlyPid = child.pid;
      return child;
    },
    killGraceMs: 50,
  }), /앱 조기 종료/);
  assert.ok(earlyPid);
  assert.equal(alive(earlyPid), false, 'open() 조기 실패 시 tracing 프로세스를 종료해야 한다');
  assert.equal(existsSync(join(folder, 'mac-early.trace')), false, '부분 .trace 폴더도 지운다');

  // 3. open() 완료 뒤 tracing 이 SIGTERM 을 무시하며 멈춰도 제한 시간 뒤 SIGKILL 로 종료한다
  let hungPid, readyResolve;
  const ready = new Promise(resolve => { readyResolve = resolve; });
  const hungOut = await record('mac', valueOf({ label: 'hung' }), {}, async (_name, _given, { hear }) => {
    hear('[프로세스] 1.0 app=1 gpu=33 web=22');
    hear('[구간] 바퀴');
    mkdirSync(join(folder, 'mac-hung.trace'), { recursive: true });
    await ready;
    return {};
  }, {
    spawnTrace: () => {
      const child = spawn(process.execPath, ['-e', 'process.on("SIGTERM", () => {}); console.log("ready"); setInterval(() => {}, 1000);'], { stdio: ['ignore', 'pipe', 'pipe'] });
      hungPid = child.pid;
      child.stdout.on('data', chunk => { if (String(chunk).includes('ready')) readyResolve(); });
      return child;
    },
    graceMs: 60,
    killGraceMs: 60,
  });
  assert.equal(hungOut, undefined);
  assert.ok(hungPid);
  assert.equal(alive(hungPid), false, '멈춘 tracing 은 SIGTERM -> SIGKILL 로 종료되어야 한다');
  assert.match(readFileSync(join(folder, 'mac-hung.trace.txt'), 'utf8'), /기록 종료 대기 시간 초과/);
  assert.equal(existsSync(join(folder, 'mac-hung.trace')), false, '제한 시간 초과 시 부분 .trace 도 지운다');
});
