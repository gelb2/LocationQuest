// 정본 [브랜치 관리](../../BRANCH-MANAGEMENT.md). 사람이 지정한 두 판을 로컬에서 한 번 비교한다.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { build, checkSource, head, version } from './build.mjs';
import { fingerprint, separate } from './inputs.mjs';
import { capture } from './capture.mjs';
import { matrix, comparePair } from './compare.mjs';
import { allScenesPassed, scenes } from './scenes.mjs';
import { suite } from './suite.mjs';
import { report } from './report.mjs';

export function outcome({ errors, pairs, checks, drawing }) {
  if (errors.length || !checks.map?.passed || !checks.tools?.passed || !drawing?.passed ||
    !allScenesPassed(drawing.parts) ||
    pairs.length !== matrix.length || !matrix.every(key => pairs.find(p => p.key === key && ['review', 'pass'].includes(p.decision)))) return 'fail';
  return pairs.some(p => p.decision === 'review') ? 'review' : 'pass';
}

// 검사별 새 프로세스와 정해진 출력 폴더를 쓴다. 한 화면이 실패해도 다음 화면과 독립 검사를 계속한다.
export async function run(reference, candidate, output) {
  if (!reference || !candidate || !output) throw Error('npm run regression -- <기준 웹> <후보 웹> <새 결과 폴더>');
  const out = resolve(output);
  separate(reference, candidate, out);
  await mkdir(out);
  const versions = await Promise.all([version(reference), version(candidate)]);
  checkSource(versions[1]);
  const inputs = [reference, candidate].map(fingerprint);
  const ledger = { inputs, started: new Date().toISOString(), head: head(), versions, checks: {}, pairs: [], errors: [] };
  const save = () => writeFile(join(out, 'result.json'), JSON.stringify(ledger, null, 2) + '\n');
  async function step(label, action) {
    console.log(label, new Date().toISOString());
    try {
      await action();
    } catch (err) {
      const message = String(err).slice(-1000);
      ledger.errors.push({ label, message });
      console.error(label, message);
    }
    await save();
  }
  for (const key of matrix) {
    const [engine, profile] = key.split('-');
    const locations = [join(out, 'before', key), join(out, 'after', key)];
    // 검사 차례를 맞바꾸어 항상 후보가 예열된 상황에 놓이지 않게 한다.
    for (const i of matrix.indexOf(key) % 2 ? [1, 0] : [0, 1]) {
      await step(key + (i ? ' 후보' : ' 기준'), async () => {
        await capture(i ? candidate : reference, locations[i], engine, profile);
      });
      await delay(1100);
    }
    await step(key + ' 비교', async () => {
      ledger.pairs.push(await comparePair(...locations, key, versions));
    });
  }
  await step('그리기', async () => {
    checkSource(versions[1]);
    ledger.drawing = await scenes(join(out, 'drawing'));
  });
  for (const key of ['map', 'tools']) {
    await step(key, async () => {
      checkSource(versions[1]);
      ledger.checks[key] = await suite(key, out);
    });
  }
  await step('판본 확인', async () => {
    checkSource(versions[1]);
    for (const [i, path] of [reference, candidate].entries()) {
      if (fingerprint(path).sha256 !== inputs[i].sha256) throw Error('검사 중 ' + (i ? '후보' : '기준') + ' 웹 자료가 변경됐습니다.');
    }
    if (head() !== ledger.head || await version(reference) !== versions[0] || await version(candidate) !== versions[1]) {
      throw Error('도중에 판본이 변경됐습니다.');
    }
  });
  ledger.finished = new Date().toISOString();
  ledger.decision = outcome(ledger);
  await save();
  await report(ledger, out);
  return ledger;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [reference, next, out] = process.argv.slice(2);
  if (!reference || !next || !out) throw Error('npm run regression -- <기준 웹> <후보 웹 또는 --build=이름> <새 결과 폴더>');
  const candidate = next.startsWith('--build=') ? await build(next.slice(8)) : next;
  const result = await run(reference, candidate, out);
  console.log('판정', result.decision, join(resolve(out), 'index.html'));
  process.exitCode = { pass: 0, fail: 1, review: 2 }[result.decision];
}
