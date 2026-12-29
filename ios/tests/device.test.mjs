import assert from 'node:assert/strict';
import test from 'node:test';
import { simulator, copyCode } from '../scripts/device.mjs';
import { options, processes } from '../scripts/local.mjs';
import { command } from '../scripts/trace.mjs';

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
