// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, sep } from 'node:path';
import { distPath, pairOf } from './folders.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));

// identify가 다른 사본의 소리 목록을 대신 읽기 전에 이 판의 입력을 확인한다.
function ownInputs(folder) {
  const dir = distPath(folder);
  function input(name) {
    const path = join(dir, name);
    assert.ok(existsSync(path) && realpathSync(path).startsWith(dir + sep), '이 판에 없는 파일 ' + path);
    const file = statSync(path);
    assert.ok(file.isFile() && file.size, '비어 있는 입력 ' + path);
    return path;
  }
  const files = read(input('game-map/battle-prefetch.json'));
  assert.ok(Array.isArray(files) && files.length, '전투 파일 목록이 비었습니다.');
  for (const file of files) {
    assert.ok(typeof file === 'string' && file.trim() && !isAbsolute(file) && !file.split(sep).includes('..'), '전투 파일 경로가 잘못됐습니다.');
    input(join('game-map', file));
  }
  input('game-map/index.html');
  const audio = read(input('game-mode/audio/sounds.json'));
  assert.ok(audio && typeof audio === 'object' && Object.keys(audio).length, '소리 목록이 비었습니다.');
  return dir;
}

// 운영과 후보의 커밋은 빌드 담당의 기록과 독립적으로 지정한다. 측정 결과에서 거꾸로 채우지 않는다.
export function comparison(folders, { versions: file, production, candidate }) {
  if ([file, production, candidate].every(value => value === undefined)) {
    const builds = pairOf(folders);
    assert.ok(!builds.a.grouped && builds.b.grouped, '앞은 운영판 v1.0.72, 뒤는 남은 벽을 묶은 후보 판이어야 합니다.');
    return { builds };
  }
  assert.ok(file && production && candidate, '--versions, --production, --candidate를 함께 지정하세요.');
  assert.notEqual(production, candidate, '두 판의 커밋이 같습니다.');
  const record = read(file), versions = {};
  for (const [side, expected] of [['a', production], ['b', candidate]]) {
    const { commit, assets } = record?.[side] ?? {};
    assert.ok(typeof commit === 'string' && /^[0-9a-f]{40}$/.test(commit) && commit === expected, side + '판 커밋을 확인하세요.');
    assert.ok(typeof assets === 'string' && /^[0-9a-f]{64}$/.test(assets), side + '판 해시 형식이 잘못됐습니다.');
    versions[side] = { commit, assets };
  }
  const builds = pairOf(folders.map(ownInputs));
  for (const side of ['a', 'b']) {
    assert.equal(builds[side].audio, join(builds[side].dir, 'game-mode'), side + '판 소리 목록이 바뀌었습니다.');
    assert.equal(builds[side].assets, versions[side].assets, side + '판 전투 파일 해시가 빌드 기록과 다릅니다.');
  }
  return { builds, versions };
}

// 이어 잴 때는 두 기록부터 대조한다. 기존 측정에 새 판본을 붙이지 않는다.
export function evidence(output, { builds, versions }, check) {
  const names = existsSync(output) ? readdirSync(output).map(name => name.normalize()) : [];
  const records = [['빌드.json', builds], ['판본.json', versions]];
  for (const [name, data] of records) {
    if (!names.includes(name)) continue;
    const path = join(output, name);
    assert.ok(lstatSync(path).isFile(), '기록 파일을 확인하세요. ' + name);
    assert.deepEqual(read(path), data, '기존 기록과 다릅니다. ' + name);
  }
  if (versions && names.some(name => /^(자리|주행)-/.test(name))) {
    assert.ok(records.every(([name]) => names.includes(name)), '기존 측정의 빌드나 판본 기록이 없습니다.');
  }
  if (check) return;
  mkdirSync(output, { recursive: true });
  for (const [name, data] of records) {
    if (data && !names.includes(name)) writeFileSync(join(output, name), JSON.stringify(data) + '\n', { flag: 'wx' });
  }
}
