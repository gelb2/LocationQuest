// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { identify } from './folders.mjs';
import { comparison, evidence } from './versions.mjs';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ruins-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const roots = ['a', 'b'].map(side => {
    const root = join(dir, side);
    function put(name, value) {
      const path = join(root, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, value);
    }
    put('game-map/index.html', side);
    put('game-map/battle-prefetch.json', '["assets/battle.js"]');
    put('game-map/assets/battle.js', side + ' Ruin wall shadows');
    put('game-mode/audio/sounds.json', JSON.stringify({ side }));
    put('game-map/cities/seoul/tiles/index.json', '{}');
    put('game-map/cities/seoul/buildings/current.json', '{}');
    return root;
  });
  const options = { production: '1'.repeat(40), candidate: '2'.repeat(40), versions: join(dir, 'record.json') };
  const record = {
    a: { commit: options.production, assets: identify(roots[0]).assets },
    b: { commit: options.candidate, assets: identify(roots[1]).assets },
  };
  writeFileSync(options.versions, JSON.stringify(record));
  return { roots, options, record, output: join(dir, 'results') };
}

test('기본 비교는 묶기 전후만 받고 판본을 지정하면 두 판의 실제 파일을 대조한다', t => {
  const { roots, options, record } = fixture(t);
  assert.throws(() => comparison(roots, {}), /v1.0.72/);
  assert.deepEqual(comparison([join(roots[0], 'game-map'), roots[1]], options).versions, record);
  assert.throws(() => comparison(roots.toReversed(), options), /해시가 빌드 기록과/);
  assert.throws(() => comparison([roots[0], roots[0]], options), /전투 입력이 같습니다/);
  assert.throws(() => comparison(roots, { ...options, candidate: options.production }), /커밋이 같습니다/);
  assert.throws(() => comparison(roots, { ...options, candidate: '3'.repeat(40) }), /b판 커밋/);
  writeFileSync(join(roots[0], 'game-map/assets/battle.js'), '예전 벽');
  assert.throws(() => comparison(roots, options), /a판 전투 파일 해시/);
  assert.equal(comparison(roots, {}).builds.a.grouped, false);
  assert.throws(() => comparison(roots, { versions: options.versions }), /함께 지정/);
});

test('판본 인자와 기록이 비었거나 두 판이 뒤바뀌거나 커밋과 해시 형식이 틀리면 거절한다', t => {
  const { roots, options, record } = fixture(t);
  for (const key of Object.keys(options)) assert.throws(() => comparison(roots, { ...options, [key]: '' }), /함께 지정/);
  for (const value of [null, {}, { a: record.a }, { a: record.b, b: record.a }]) {
    writeFileSync(options.versions, JSON.stringify(value));
    assert.throws(() => comparison(roots, options), /커밋/);
  }
  for (const commit of ['1'.repeat(39), 'z'.repeat(40)]) {
    writeFileSync(options.versions, JSON.stringify({ ...record, a: { ...record.a, commit } }));
    assert.throws(() => comparison(roots, { ...options, production: commit }), /a판 커밋/);
  }
  for (const assets of ['', 'b'.repeat(63), 'x'.repeat(64)]) {
    writeFileSync(options.versions, JSON.stringify({ ...record, b: { ...record.b, assets } }));
    assert.throws(() => comparison(roots, options), /b판 해시 형식/);
  }
});

test('빈 입력과 다른 판의 소리 목록을 거절한다', t => {
  const { roots, options } = fixture(t);
  for (const [file, value] of [['game-map/battle-prefetch.json', '[]'], ['game-map/index.html', ''],
    ['game-map/assets/battle.js', ''], ['game-mode/audio/sounds.json', '{}']]) {
    const path = join(roots[0], file), original = readFileSync(path);
    writeFileSync(path, value);
    assert.throws(() => comparison(roots, options), /비어|비었/);
    writeFileSync(path, original);
  }
  const audio = join(roots[0], 'game-mode/audio/sounds.json');
  rmSync(audio);
  assert.throws(() => comparison(roots, options), /이 판에 없는 파일/);
  symlinkSync(join(roots[1], 'game-mode/audio/sounds.json'), audio);
  assert.throws(() => comparison(roots, options), /이 판에 없는 파일/);
});

test('이어서 잴 때 기존 빌드와 판본은 그대로 두고 다른 기록이나 출처가 빠진 주행은 거절한다', t => {
  const { roots, options, output } = fixture(t);
  const pair = comparison(roots, options);
  evidence(output, pair, false);
  const build = join(output, '빌드.json'), version = join(output, '판본.json');
  for (const [path, data] of [[build, pair.builds], [version, pair.versions]]) {
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), data);
    const spaced = JSON.stringify(data, null, 2);
    writeFileSync(path, spaced);
    evidence(output, pair, false);
    assert.equal(readFileSync(path, 'utf8'), spaced);
    writeFileSync(path, 'null');
    for (const check of [true, false]) assert.throws(() => evidence(output, pair, check), /기존 기록/);
    assert.equal(readFileSync(path, 'utf8'), 'null');
    writeFileSync(path, spaced);
  }
  writeFileSync(version, JSON.stringify({ ...pair.versions, a: { ...pair.versions.a, commit: '3'.repeat(40) } }));
  assert.throws(() => evidence(output, pair, false), /기존 기록/);
  rmSync(version);
  writeFileSync(join(output, '주행-을지로-1-a-40.json'), '{}');
  assert.throws(() => evidence(output, pair, false), /기존 측정/);
  assert.equal(existsSync(version), false);
});

test('--check는 판본과 서버를 확인하고 결과 폴더를 만들지 않는다', t => {
  const { roots, options, output } = fixture(t);
  const check = (...args) => spawnSync(process.execPath, [join(import.meta.dirname, 'measure.mjs'), ...roots, '1', '강남', '40', '--check', ...args],
    { encoding: 'utf8', env: { ...process.env, RESULTS: output } });
  const flags = Object.entries(options).map(([key, value]) => '--' + key + '=' + value);
  const current = check(...flags);
  assert.equal(current.status, 0, current.stderr);
  assert.match(current.stdout, /두 폴더 확인/);
  assert.equal(existsSync(output), false);
  writeFileSync(join(roots[0], 'game-map/assets/battle.js'), '예전 벽');
  assert.match(check(...flags).stderr, /a판 전투 파일 해시/);
  const legacy = check();
  assert.equal(legacy.status, 0, legacy.stderr);
  assert.equal(existsSync(output), false);
});
