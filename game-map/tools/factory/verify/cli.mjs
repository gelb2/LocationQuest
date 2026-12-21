#!/usr/bin/env node
// 검증 명령. 설계 3.1의 모양: <모듈> --tiles <쉼표 목록> --run <실행 번호> --out F/verify.
//   node cli.mjs --zone cheongnyangni [--jobs 2] [--out <폴더>] [--overrides <폴더>] [--run <번호>] [--keys a,b]
//   node cli.mjs --tiles -5_-5,-5_-4     --all(대조표가 있는 조각 전부)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { failures } from './accept.mjs';
import { HERE, OUT, allFactsTiles, zoneTiles } from './paths.mjs';
import { fileHash, hash12, writeJson } from './io.mjs';
import { factsFile } from './source.mjs';

const args = process.argv.slice(2);
const take = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

if (!isMainThread) {
  const { verifyTile } = await import('./tile.mjs');
  parentPort.on('message', async job => {
    if (job === 'stop') process.exit(0);
    const result = await verifyTile(job.tile, { ...workerData, only: workerData.only ? new Set(workerData.only) : undefined, log: line => console.log(line) });
    parentPort.postMessage(result);
  });
  parentPort.postMessage('ready');
} else {
  const zone = take('--zone');
  const tiles = (take('--tiles')?.split(',') ?? []).concat(zone ? zoneTiles(zone) : []).concat(args.includes('--all') ? allFactsTiles() : []).filter(Boolean);
  if (!tiles.length) { console.error('--zone <구역> 또는 --tiles <조각,조각>'); process.exit(2); }
  const out = take('--out') ?? OUT, overrides = take('--overrides'), jobs = Math.min(10, Math.max(1, Number(take('--jobs') ?? 2))), run = take('--run') ?? 'manual';
  const only = take('--keys')?.split(','), partial = Boolean(only || args.includes('--limit'));
  if (partial && (!take('--out') || resolve(out) === resolve(OUT))) throw new Error('부분 검사에는 별도 --out 폴더를 지정한다');
  if (new Set(tiles).size !== tiles.length || !tiles.every(id => /^-?\d+_-?\d+$/u.test(id))) throw new Error('조각 목록이 잘못됐다');
  if (args.includes('--limit') && !(Number.isInteger(Number(take('--limit'))) && Number(take('--limit')) > 0)) throw new Error('잘못된 --limit');
  if (!Number.isInteger(jobs)) throw new Error('잘못된 --jobs');
  // 실행기가 넘기는 대조표 해시(LQ_FACTS_HASH)를 결과에 적고, 도는 동안 대조표 파일이 바뀌면 실패로 끝낸다.
  const factsNow = () => hash12(Buffer.from(tiles.map(t => `${t}:${fileHash(factsFile(t)) ?? 'none'}`).join('|')));
  const factsAtStart = factsNow(), factsGiven = process.env.LQ_FACTS_HASH ?? null;
  const started = Date.now(), results = [], queue = [...tiles];
  const common = { out, overrides, only, factsHash: factsGiven, force: args.includes('--force'), limit: take('--limit') ? Number(take('--limit')) : undefined };
  await new Promise(resolve => {
    let live = 0;
    const spawn = () => {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: common, argv: args });
      live++;
      const next = () => { const tile = queue.shift(); if (tile) worker.postMessage({ tile }); else { worker.postMessage('stop'); } };
      worker.on('message', message => { if (message !== 'ready') results.push(message); next(); });
      worker.on('exit', () => { if (!--live) resolve(); });
      worker.on('error', error => { console.error(error); results.push({ error: String(error) }); });
    };
    for (let i = 0; i < jobs; i++) spawn();
  });
  const sum = (f) => results.reduce((s, r) => s + (r.counts ? f(r.counts) : 0), 0);
  const failTotals = {}, skipTotals = {}, searching = { 층수: 0, 높이: 0, 지붕: 0 }, owners = {};
  let unexplained = 0;
  for (const r of results) {
    for (const [id, n] of Object.entries(r.counts?.fail ?? {})) failTotals[id] = (failTotals[id] ?? 0) + n;
    for (const [id, n] of Object.entries(r.counts?.skipped ?? {})) skipTotals[id] = (skipTotals[id] ?? 0) + n;
    for (const f of Object.keys(searching)) searching[f] += r.counts?.searching?.[f] ?? 0;
    for (const [owner, checks] of Object.entries(r.counts?.owners ?? {})) for (const [id, n] of Object.entries(checks)) { owners[owner] ??= {}; owners[owner][id] = (owners[owner][id] ?? 0) + n; }
    unexplained += r.counts?.unexplained ?? 0;
  }
  // 20절 15번: 같은 모양 지문이 다른 건물에 있으면(크기만 바꿔 쓴 모형) 알린다.
  const byPrint = new Map();
  for (const r of results) for (const [key, print] of r.fingerprints ?? []) byPrint.set(print, (byPrint.get(print) ?? new Set()).add(key));
  const duplicateModels = [...byPrint.values()].filter(keys => keys.size > 1).map(keys => [...keys]);
  const factsAtEnd = factsNow(), factsChanged = factsAtEnd !== factsAtStart;
  const summary = { factsHash: { given: factsGiven, atStart: factsAtStart, atEnd: factsAtEnd, changed: factsChanged }, v: 1, run, zone: zone ?? null, thresholdsHash: fileHash(join(HERE, 'thresholds.json')), tiles: results.map(r => r.tile), seconds: +((Date.now() - started) / 1000).toFixed(1),
    total: sum(c => c.total), 통과: sum(c => c.통과), '뒤로 보냄': sum(c => c['뒤로 보냄']), fixed: sum(c => c.fixed), returnedToFacts: sum(c => c.returnedToFacts),
    by: { auto: sum(c => c.by.auto), settings: sum(c => c.by.settings), model: sum(c => c.by.model) }, fail: failTotals, owners, unexplained, skipped: skipTotals, searching, landmarks: { total: sum(c => c.landmarks.total), auto: sum(c => c.landmarks.auto) },
    duplicateModels, partial, ...(only ? { keys: results.flatMap(r => r.keys ?? []).sort() } : {}),
    errors: results.filter(r => r.error).map(r => r.error), hashes: Object.fromEntries(results.filter(r => r.hash).map(r => [r.tile, r.hash])) };
  summary.errors = failures(summary, tiles, only);
  writeJson(join(out, `summary-${zone ?? 'tiles'}.json`), summary);
  console.log(JSON.stringify(summary));
  process.exitCode = summary.errors.length ? 1 : 0;
}
