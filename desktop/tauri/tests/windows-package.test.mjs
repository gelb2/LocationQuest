import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { file as main } from '../../../scripts/app-name.mjs';
import { sha, walk } from '../../../tauri/scripts/files.mjs';
import { inspectWindowsDelivery, inspectWindowsSetup, newWindowsSetup, nsisExtractor, stagedWindowsWebDigest, windowsSetups } from '../scripts/windows-package.mjs';

const program = main + '.exe';
const source = JSON.stringify({ version: '1.0.73', commit: 'current' });

function scratch(t) {
  const root = mkdtempSync(join(tmpdir(), 'lq-windows-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function write(path, bytes) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  return path;
}

function pe(code = 'release', machine = 0x8664) {
  const bytes = Buffer.alloc(Math.max(96, 72 + code.length));
  bytes.writeUInt16LE(0x5a4d, 0);
  bytes.writeUInt32LE(64, 0x3c);
  bytes.writeUInt32LE(0x4550, 64);
  bytes.writeUInt16LE(machine, 68);
  bytes.write(code, 72);
  return bytes;
}

function web(folder, html) {
  write(join(folder, 'game-map', 'index.html'), html);
  write(join(folder, 'source.json'), source);
  return folder;
}

function fixture(t, { cheat = false, measure = false } = {}) {
  const release = scratch(t), html = cheat ? '<script>window.__lqCheat</script>' : '<title>ARGOS</title>';
  const expectedWeb = web(join(release, 'candidate-web'), html);
  const binary = pe(cheat || measure ? '/__probe' : 'release');
  const expectedProgram = write(join(release, program), binary);
  const files = new Map(walk(expectedWeb)), texts = new Map([['source.json', source]]);
  files.delete('source.json');
  const staged = { files, texts }, webDigest = stagedWindowsWebDigest(staged, expectedWeb);
  const populate = folder => {
    web(join(folder, 'web'), html);
    write(join(folder, program), binary);
    return folder;
  };
  return { release, binary, expectedProgram, expectedWeb, populate, opts: {
    setup: { arch: 'x64', path: join(release, 'installer.exe') }, release, extractor: 'mock-7zz', staged, webDigest, cheat, measure,
  } };
}

test('같은 이름의 지난 설치 파일을 빼고 이번에 생긴 설치 파일만 고른다', t => {
  const release = scratch(t), version = '1.0.73', folder = join(release, 'bundle', 'nsis');
  const snapshot = () => windowsSetups(release, main, version);
  assert.equal(snapshot().size, 0);
  const prior = write(join(folder, main + '_1.0.73_x64-setup.exe'), 'old');
  write(join(folder, main + ' Measure_1.0.73_x64-setup.exe'), 'measure');
  write(join(folder, main + '_1.0.73_debug.exe'), 'log');
  const before = snapshot();
  assert.equal(before.size, 1);
  assert.throws(() => newWindowsSetup(before, snapshot()), /찾은 파일 0개/);
  write(prior, 'new');
  utimesSync(prior, new Date('2026-12-29'), new Date('2026-12-29'));
  assert.equal(newWindowsSetup(before, snapshot()).path, prior);
  write(join(folder, main + '_1.0.73_arm64-setup.exe'), 'arm');
  assert.throws(() => newWindowsSetup(before, snapshot()), /찾은 파일 2개/);
});

test('7-Zip은 명시한 경로를 우선 쓰고 PATH에서도 찾는다', t => {
  const root = scratch(t), executable = process.platform === 'win32' ? '7zz.exe' : '7zz';
  const onPath = join(root, executable), custom = join(root, 'custom tool.exe');
  for (const path of [onPath, custom]) writeFileSync(path, '', { mode: 0o755 });
  assert.equal(nsisExtractor({ PATH: root }), onPath);
  assert.equal(nsisExtractor({ PATH: root, LQ_NSIS_EXTRACTOR: custom }), custom);
  assert.throws(() => nsisExtractor({ PATH: root, LQ_NSIS_EXTRACTOR: join(root, 'missing') }), /7-Zip/);
});

test('윈도 설치 파일 안의 웹과 EXE를 검사하고 펼친 폴더를 지운다', t => {
  const { opts, populate, binary } = fixture(t);
  for (const wrapped of [true, false]) {
    let temp;
    const result = inspectWindowsSetup(opts, (tool, archive, folder) => {
      temp = folder;
      assert.equal(tool, opts.extractor);
      assert.ok(isAbsolute(archive));
      const payload = populate(wrapped ? join(folder, '$INSTDIR') : folder);
      write(join(payload, 'uninstall.exe'), 'installer metadata');
      write(join(folder, '$PLUGINSDIR', 'System.dll'), 'installer metadata');
    });
    assert.equal(result.count, 2);
    assert.equal(result.digest, opts.webDigest);
    assert.equal(result.programDigest, sha(binary));
    assert.equal(existsSync(temp), false);
  }
});

test('풀기와 대조 어느 단계에서 실패해도 임시 설치 폴더를 지운다', t => {
  const { opts, populate } = fixture(t);
  const failures = [
    [folder => { write(join(folder, 'partial'), 'partial'); throw new Error('압축 오류'); }, /압축 오류/],
    [folder => rmSync(join(populate(folder), 'web', 'game-map', 'index.html')), /웹 파일이나 빌드 정보가 없습니다/],
    [folder => write(join(populate(folder), 'web', 'source.json'), '{"commit":"earlier"}'), /다름 source\.json/],
    [folder => write(join(populate(folder), 'web', 'game-map', 'extra.js'), 'file'), /더 있음 game-map\/extra\.js/],
    [folder => write(join(populate(folder), program), pe('another')), /실행 파일과 다릅니다/],
    [folder => write(join(populate(folder), program), pe('release', 0xaa64)), /x64여야/],
    [folder => write(join(populate(folder), 'Measure.exe'), pe('/__probe')), /예상하지 않은 파일/],
  ];
  for (const [populateFailure, reason] of failures) {
    let temp;
    assert.throws(() => inspectWindowsSetup(opts, (_, __, folder) => {
      temp = folder;
      populateFailure(folder);
    }), reason);
    assert.equal(existsSync(temp), false);
  }
});

test('웹 파일이 양쪽에서 함께 달라져도 빌드 직전 해시에서 잡는다', t => {
  const { opts, expectedWeb, populate } = fixture(t);
  assert.throws(() => inspectWindowsSetup(opts, (_, __, folder) => {
    populate(folder);
    write(join(expectedWeb, 'game-map', 'index.html'), '<title>new</title>');
    write(join(folder, 'web', 'game-map', 'index.html'), '<title>new</title>');
  }), /웹 빌드가 바뀌었습니다/);
});

test('빌드 전에 스테이징한 웹 파일이 다르면 설치 파일 만들기를 중단한다', t => {
  const { opts, expectedWeb } = fixture(t);
  write(join(expectedWeb, 'source.json'), '{"commit":"earlier"}');
  assert.throws(() => stagedWindowsWebDigest(opts.staged, expectedWeb), /빌드와 다릅니다[\s\S]*다름 source\.json/);
});

test('빌드 전 웹 해시가 없거나 유효하지 않으면 설치 파일을 풀지 않는다', t => {
  const { opts } = fixture(t);
  for (const webDigest of [undefined, '', 'invalid']) {
    assert.throws(() => inspectWindowsSetup({ ...opts, webDigest }, () => assert.fail('설치 파일을 풀면 안 됩니다')),
      /만들기 전 웹 해시가 필요합니다/);
  }
});

test('정식 웹을 넣은 Measure도 정식 EXE로 통과하지 않는다', t => {
  const { opts, populate, expectedWeb, expectedProgram } = fixture(t, { measure: true });
  const delivery = populate(join(opts.release, 'delivery'));
  assert.throws(() => inspectWindowsDelivery(delivery, expectedWeb, expectedProgram), /정식 실행 파일에 검사 기능/);
  assert.throws(() => inspectWindowsSetup({ ...opts, measure: false }, () => assert.fail('압축 풀기 전에 검사해야 합니다')), /정식 실행 파일에 검사 기능/);
  assert.equal(inspectWindowsSetup(opts, (_, __, folder) => populate(folder)).count, 2);
});

test('치트판과 정식판을 웹 표식과 네이티브 검사 기능으로 대조한다', t => {
  const { opts, populate, expectedProgram } = fixture(t, { cheat: true });
  assert.equal(inspectWindowsSetup(opts, (_, __, folder) => populate(folder)).count, 2);
  assert.throws(() => inspectWindowsSetup({ ...opts, cheat: false, measure: true }, (_, __, folder) => populate(folder)), /치트 코드가 있습니다/);
  write(expectedProgram, pe());
  assert.throws(() => inspectWindowsSetup(opts, () => assert.fail('압축 풀기 전에 검사해야 합니다')), /시험판 실행 파일에 검사 기능이 없습니다/);
});

test('전달 폴더는 정식 EXE와 웹 자산이 있는 경우만 통과한다', t => {
  const { release, populate, expectedWeb, expectedProgram, opts } = fixture(t);
  const delivery = populate(join(release, 'delivery'));
  assert.equal(inspectWindowsDelivery(delivery, expectedWeb, expectedProgram).digest, opts.webDigest);
  write(join(delivery, program), pe('/__probe'));
  assert.throws(() => inspectWindowsDelivery(delivery, expectedWeb, expectedProgram), /정식 실행 파일에 검사 기능/);
  populate(delivery);
  write(join(delivery, 'setup.exe'), 'installer');
  assert.throws(() => inspectWindowsDelivery(delivery, expectedWeb, expectedProgram), /예상하지 않은 파일/);
});

test('독립 앱의 설치 파일은 제 실행 파일 이름, 한 모드의 웹, 제품 표식으로 검사한다', t => {
  const release = scratch(t), name = 'Seoul Atlas', marker = 'LQ_VARIANT:atlas:prod:explore', exe = name + '.exe';
  const binary = pe(`\0${marker}\0`);
  write(join(release, exe), binary);
  const site = folder => {
    for (const page of ['home', 'explore']) write(join(folder, 'game-map', page + '.html'), '<title>Seoul Atlas</title>');
    write(join(folder, 'source.json'), source);
    return folder;
  };
  const expectedWeb = site(join(release, 'candidate-web'));
  const files = new Map(walk(expectedWeb)), texts = new Map([['source.json', source]]);
  files.delete('source.json');
  const staged = { files, texts };
  const opts = { setup: { arch: 'x64', path: join(release, 'installer.exe') }, release, extractor: 'mock', staged, webDigest: stagedWindowsWebDigest(staged, expectedWeb), name, mode: 'explore', marker };
  const populate = folder => { site(join(folder, 'web')); write(join(folder, exe), binary); };
  assert.equal(inspectWindowsSetup(opts, (_, __, folder) => populate(folder)).count, 3);
  for (const [spoil, reason] of [
    [folder => write(join(folder, program), binary), /예상하지 않은 파일/],
    [folder => write(join(folder, 'web', 'game-map', 'battle.html'), 'other'), /forbidden/],
    [folder => rmSync(join(folder, 'web', 'game-map', 'explore.html')), /Missing standalone entry/],
    [folder => write(join(folder, exe), pe('release')), /제품 표식이 없습니다/],
  ]) assert.throws(() => inspectWindowsSetup(opts, (_, __, folder) => { populate(folder); spoil(folder); }), reason);
  assert.throws(() => inspectWindowsSetup({ ...opts, marker: 'LQ_VARIANT:breach:prod:battle' }, () => assert.fail('풀기 전에 검사한다')), /제품 표식/);
});
