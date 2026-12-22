#!/usr/bin/env node
// 5절 통과 기준과 건물 복사·차양·간판 약속을 결과 파일에서 직접 센다.
//   node verify.mjs --zone cheongnyangni [--shape <폴더>] [--rerun]   (--rerun: 같은 입력으로 한 번 더 돌려 해시를 견준다)
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalJson, checkSettings, facadePreset } from './shared.mjs';
import { loadLandmarkKeys } from './landmarks.mjs';
import { fileHash, readJson } from './io.mjs';
import { OUT, factsFile, hasFacts, zoneTiles } from './paths.mjs';
import { readFacts } from './decide.mjs';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const take = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []))[0];
const zone = take('--zone');
const dir = take('--shape') ?? OUT;
const tiles = zoneTiles(zone);
const landmarks = loadLandmarkKeys().keys;
const report = { zone, tiles: tiles.length, buildings: 0, withSettings: 0, invalid: 0, copies: 0, copiesDifferent: 0, copiesMissing: 0, landmarkBuildings: 0, landmarkCivicWrong: 0,
  awning: { on: 0, byClass: {}, glassOn: 0, tallOn: 0 }, signDuplicates: 0, hanok: { candidates: 0, hanokWalls: 0, share: null, min: 0.97 }, presetCount: {}, warnings: [], signs: 0, signsSkippedShopName: 0, searching: 0, voteWithoutState: 0, ruleCounts: {}, roofRules: {}, entranceRules: {}, hashes: {} };
const owner = new Map();
const files = new Map();
for (const tile of tiles) {
  const facts = readJson(factsFile(tile)).buildings;
  const file = readJson(join(dir, `${tile}.json.gz`));
  const why = readJson(join(dir, `${tile}.why.json.gz`));
  const whyHash = args.includes('--rerun') ? fileHash(join(dir, `${tile}.why.json.gz`)) : null;
  files.set(tile, { facts, file, why, whyHash });
  report.hashes[tile] = fileHash(join(dir, `${tile}.json.gz`));
  for (const key of Object.keys(facts)) owner.set(key, tile);
}
for (const [tile, { facts, file, why }] of files) {
  for (const key of Object.keys(facts)) {
    report.buildings += 1;
    const s = file.buildings[key];
    if (!s) continue;
    report.withSettings += 1;
    if (!checkSettings(s).ok) report.invalid += 1;
    const w = why[key] ?? {};
    const rule = (w.facade ?? '').split('/')[0];
    if (w.state === '찾는 중') report.searching += 1;
    if (rule.startsWith('14') && w.state !== '찾는 중') report.voteWithoutState += 1;
    report.ruleCounts[rule] = (report.ruleCounts[rule] ?? 0) + 1;
    report.roofRules[(w.roof ?? '').replace(/!.*/, '')] = (report.roofRules[(w.roof ?? '').replace(/!.*/, '')] ?? 0) + 1;
    report.entranceRules[(w.entrance ?? '').replace(/!.*/, '')] = (report.entranceRules[(w.entrance ?? '').replace(/!.*/, '')] ?? 0) + 1;
    const preset = s.facade.preset;
    report.presetCount[preset] = (report.presetCount[preset] ?? 0) + 1;
    if (readFacts(key, facts[key]).hanokLike) { report.hanok.candidates += 1; if (preset === 'hanok-plaster') report.hanok.hanokWalls += 1; }
    if (landmarks.has(key)) { report.landmarkBuildings += 1; if (s.civic !== 'none') report.landmarkCivicWrong += 1; }
    if (s.entrance?.canopy && s.entrance.type !== 'canopy') {
      const cls = w.awning ?? '?';
      report.awning.on += 1;
      report.awning.byClass[cls] = (report.awning.byClass[cls] ?? 0) + 1;
      const f = facadePreset(s.facade.preset);
      if (f.finish === 'glass' || f.window === 'curtain') report.awning.glassOn += 1;
      if ((s.facts?.floors ?? 1) >= 6) report.awning.tallOn += 1;
    }
    if (s.signs) {
      report.signs += s.signs.length;
      const texts = s.signs.map((x) => x.text.replace(/\s/g, '').toLowerCase());
      if (new Set(texts).size !== texts.length) report.signDuplicates += 1;
      const shop = (facts[key].x?.groundShops ?? []).map((g) => g.name.replace(/\s/g, '').toLowerCase());
      if (texts.some((t) => shop.includes(t))) report.signDuplicates += 1;
    }
    if (w.sign === 's0:shop-name') report.signsSkippedShopName += 1;
  }
  // 이웃에서 걸친 복사본: 소속 조각의 설정과 한 글자도 다르지 않아야 한다.
  for (const key of Object.keys(file.buildings)) {
    if (facts[key]) continue;
    report.copies += 1;
    const home = owner.get(key);
    const ownerFile = home ? files.get(home) : null;
    if (!ownerFile) {
      const other = [...new Set(zoneTiles(zone))].length; // 구역 밖 조각이 소속이면 그 조각의 파일을 읽는다
      const guess = Object.keys(readJson(join(dir, `${tile}.json.gz`)).inputs).filter((k) => k.startsWith('facts/')).map((k) => k.slice(6)).filter((t) => hasFacts(t) && !files.has(t));
      let found = null;
      for (const t of guess) { try { const f = readJson(join(dir, `${t}.json.gz`)); if (f.buildings[key] && readJson(factsFile(t)).buildings[key]) { found = f.buildings[key]; break; } } catch { /* 구역 밖 조각의 파일이 없으면 비교하지 않는다 */ } }
      if (found === null) { report.copiesMissing += 1; continue; }
      if (canonicalJson(found) !== canonicalJson(file.buildings[key])) report.copiesDifferent += 1;
      continue;
    }
    if (canonicalJson(ownerFile.file.buildings[key]) !== canonicalJson(file.buildings[key])) report.copiesDifferent += 1;
  }
}
if (args.includes('--rerun')) {
  const second = mkdtempSync(join(tmpdir(), 'lq-shape-rerun-'));
  const signals = ['SIGHUP', 'SIGINT', 'SIGTERM'];
  let child;
  const cancel = signal => { report.rerunSignal = signal; child.kill(signal); };
  report.rerunSame = false;
  try {
    child = spawn(process.execPath, [fileURLToPath(new URL('./index.mjs', import.meta.url)), '--zone', zone, '--out', second], { stdio: ['ignore', 'ignore', 'inherit'] });
    for (const signal of signals) process.on(signal, cancel);
    const [status, signal] = await once(child, 'close');
    report.rerunExit = status;
    if (signal) report.rerunSignal = signal;
    if (status === 0 && !report.rerunSignal && tiles.length) {
      report.rerunSame = tiles.every(t => report.hashes[t] && files.get(t).whyHash
        && fileHash(join(second, `${t}.json.gz`)) === report.hashes[t]
        && fileHash(join(second, `${t}.why.json.gz`)) === files.get(t).whyHash);
    }
  } catch (error) {
    report.rerunError = error.message;
  } finally {
    for (const signal of signals) process.off(signal, cancel);
    rmSync(second, { recursive: true, force: true });
  }
  if (!report.rerunSame) console.error('외벽 재실행 실패:', report.rerunError ?? report.rerunSignal ?? (report.rerunExit ? `종료 코드 ${report.rerunExit}` : '산출물 누락 또는 불일치'));
}
report.hanok.share = report.hanok.candidates ? Number((report.hanok.hanokWalls / report.hanok.candidates).toFixed(4)) : null;

// 앞 실행과 비교: 규칙별 건수, 외벽 비율, 한옥 벽 비율, 찾는 중이 크게 바뀌면 경고한다. --accept 로 이번 값을 새 기준으로 둔다.
const baselinePath = join(dir, `baseline-${zone}.json`);
const now = { buildings: report.buildings, rules: report.ruleCounts, preset: Object.fromEntries(Object.entries(report.presetCount).map(([k, n]) => [k, Number(((100 * n) / report.buildings).toFixed(2))])), hanokShare: report.hanok.share, searching: report.searching };
if (existsSync(baselinePath)) {
  const before = JSON.parse(readFileSync(baselinePath, 'utf8'));
  const warn = (text) => report.warnings.push(text);
  if (Math.abs(now.buildings - before.buildings) > 0.05 * before.buildings) warn(`건물 수 ${before.buildings} → ${now.buildings}`);
  for (const rule of new Set([...Object.keys(before.rules), ...Object.keys(now.rules)])) {
    const a = before.rules[rule] ?? 0, b = now.rules[rule] ?? 0;
    if (Math.abs(b - a) > 100 && Math.abs(b - a) > 0.25 * Math.max(a, 1)) warn(`규칙 ${rule} ${a} → ${b}건`);
  }
  for (const name of new Set([...Object.keys(before.preset), ...Object.keys(now.preset)])) {
    const a = before.preset[name] ?? 0, b = now.preset[name] ?? 0;
    if (Math.abs(b - a) > 2) warn(`외벽 ${name} ${a}% → ${b}%`);
  }
  if (before.hanokShare !== null && now.hanokShare !== null && Math.abs(now.hanokShare - before.hanokShare) > 0.02) warn(`한옥 후보의 한옥 벽 비율 ${before.hanokShare} → ${now.hanokShare}`);
  if (Math.abs(now.searching - before.searching) > 0.25 * Math.max(before.searching, 1)) warn(`찾는 중 ${before.searching} → ${now.searching}채`);
}
const hanokBad = report.hanok.share !== null && report.hanok.share < report.hanok.min;
if (hanokBad) console.error(`실패: 한옥 후보(목구조 2층 이하, 기와이거나 지붕 재료 없음)의 한옥 벽 비율 ${report.hanok.share} < ${report.hanok.min}`);
const rerunBad = args.includes('--rerun') && (report.rerunExit !== 0 || !report.rerunSame);
const bad = hanokBad || report.withSettings !== report.buildings || report.invalid || report.copiesDifferent || report.landmarkCivicWrong || report.voteWithoutState || report.signDuplicates || report.awning.glassOn || report.awning.tallOn || rerunBad;
if (!bad && (!existsSync(baselinePath) || args.includes('--accept'))) {
  writeFileSync(baselinePath, JSON.stringify(now));
  report.baseline = '새 기준으로 둠';
}
for (const text of report.warnings) console.error(`경고(앞 실행과 크게 다름): ${text}`);
console.log(JSON.stringify(report, null, 1));
process.exitCode = bad ? 1 : 0;
