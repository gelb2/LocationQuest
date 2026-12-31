import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { deviceEdition, open, stop } from '../scripts/device.mjs';
import { onMac, over } from '../scripts/local.mjs';
import { receiver, wrap } from '../scripts/mac.mjs';
import { watchMemory } from '../scripts/memory.mjs';

test('맥에서 도는 것과 기기를 가르고, 앱의 말이 끝났음을 안다', () => {
  assert.deepEqual(['mac', 'sim:iPad (A16)', 'iphone', 'ipad'].map(onMac), [true, true, false, false]);
  assert.deepEqual(['[끝] 180.2', '[열기 실패] 1.0 없는 판', '[보고] 12.0 300자'].map(over), [true, true, false]);
});

test('메모리는 구간마다 그때의 값과 앞 구간부터의 최고를 적고, 나중에 생긴 그리기 프로세스도 잰다', () => {
  const MB = 1048576, sizes = [{ 22: 100 * MB }, { 22: 900 * MB, 33: 500 * MB }, { 22: 700 * MB, 33: 400 * MB }, { 22: 800 * MB }];
  const memory = watchMemory(() => sizes.shift(), 1e6);
  for (const line of ['[프로세스] 1.0 app=11 web=22', '[프로세스] 9.0 app=11 gpu=33 web=22', '[구간] 20.1 열림', '[log] 21.0 [구간] 21 아님', '[구간] 95.0 그대로']) memory.hear(line);
  memory.stop();
  assert.deepEqual(memory.marks, [{ mark: '열림', now: { gpu: 400, web: 700 }, peak: { gpu: 500, web: 900 } }, { mark: '그대로', now: { web: 800 }, peak: { web: 800 } }]);
});

test('앱이 보낸 말과 두 결과만 받고 다른 주소는 거절한다', async () => {
  const got = [], server = receiver({ line: text => got.push(text), file: (kind, text) => got.push(kind + ' ' + text) });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const send = (kind, body) => fetch(`http://127.0.0.1:${server.address().port}/${kind}`, { method: 'POST', body }).then(answer => answer.status);
  try {
    assert.deepEqual([await send('line', '[구간] 3.0 열림'), await send('told', '{"complete":true}'), await send('app', '{}'), await send('other', 'x')], [200, 200, 200, 404]);
    assert.deepEqual(got, ['[구간] 3.0 열림', 'told {"complete":true}', 'app {}']);
  } finally { server.close(); server.closeAllConnections(); }
});

test('맥에서 켤 앱은 iPad 앱이 깔리는 모양으로 감싸고, 다시 감싸면 앞의 것이 남지 않는다', { skip: process.platform !== 'darwin' }, t => {
  const place = mkdtempSync(join(tmpdir(), 'lq-mac-')), app = join(place, 'SBCheat.app'), to = join(place, 'mac/SBCheat.app'), inside = join(to, 'Wrapper/SBCheat.app');
  t.after(() => rmSync(place, { recursive: true, force: true }));
  mkdirSync(join(app, 'assets'), { recursive: true });
  writeFileSync(join(app, 'assets/old'), '앞'); symlinkSync('assets/old', join(app, 'link'));
  wrap(app, to);
  assert.equal(readlinkSync(join(to, 'WrappedBundle')), 'Wrapper/SBCheat.app');
  assert.ok(lstatSync(inside).isDirectory());
  assert.equal(readlinkSync(join(inside, 'link')), 'assets/old');
  rmSync(join(app, 'assets/old')); writeFileSync(join(app, 'assets/new'), '뒤');
  wrap(app, to);
  assert.deepEqual(readdirSync(join(to, 'WrappedBundle/assets')), ['new']);
});

test('Mac open and stop use the selected product and channel without invoking device or measurement tools', { skip: process.platform !== 'darwin' }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'lq-mac-variants-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const running = new Map();
  const noMatch = () => Object.assign(new Error('No matching process'), { status: 1 });
  const command = (tool, args) => {
    if (tool.endsWith('/lsregister')) return assert.ok(existsSync(args[1]));
    if (tool === 'open') {
      const [fresh, shell, separator, mark, ...rest] = args;
      assert.equal(fresh, '-n');
      assert.equal(separator, '--args');
      assert.match(mark, /^--lq-open=[a-f0-9]{64}$/);
      assert.deepEqual(rest, []);
      running.set(mark, shell);
      return;
    }
    if (tool === 'pkill' || tool === 'pgrep') {
      const pattern = new RegExp(args.at(-1));
      const match = [...running.keys()].find(mark => pattern.test(`executable ${mark}`));
      if (!match) throw noMatch();
      if (tool === 'pkill') {
        assert.equal(args[0], '-TERM');
        running.delete(match);
      }
      return;
    }
    assert.fail(`Unexpected command: ${tool}`);
  };

  const selected = [];
  for (const product of ['atlas', 'breach']) for (const channel of ['dev', 'prod']) {
    const edition = deviceEdition('open', { product, channel });
    edition.work = join(dir, product, channel);
    const target = product === 'atlas' ? 'SeoulAtlas' : 'SeoulBreach';
    const config = channel === 'dev' ? 'Development' : 'Release';
    const built = join(edition.work, 'derived-mac/Build/Products', config + '-iphoneos', target + '.app');
    mkdirSync(join(built, '_CodeSignature'), { recursive: true });
    writeFileSync(join(built, 'Info.plist'), edition.id);
    await open('mac', edition, command);
    const shell = [...running.values()].at(-1);
    assert.equal(readFileSync(join(shell, 'WrappedBundle/Info.plist'), 'utf8'), edition.id);
    selected.push({ edition, shell });
  }
  assert.equal(running.size, 4);
  for (const [index, { edition, shell }] of selected.entries()) {
    await stop('mac', edition, command);
    assert.ok(!existsSync(shell));
    assert.deepEqual([...running.values()], selected.slice(index + 1).map(other => other.shell));
  }
});
