// 조각 하나의 건물 전부를 검증하고 1.9의 파일을 쓴다.
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { FACTORY_DIR, OUT, F } from './paths.mjs';
import { canonical, fileHash, hash12, readIfExists, writeJson } from './io.mjs';
import { thresholds, verifyBuilding } from './engine.mjs';
import { loadJudged, loadLandmarks, loadScene, loadTileInputs, mergeSettings } from './source.mjs';
import { useKit } from './mesh.mjs';
import { expectedOf } from './expected.mjs';
import { HERE } from './paths.mjs';

const thresholdsHash = fileHash(join(HERE, 'thresholds.json'));
/** 이 프로그램과 materials의 부품 조립 코드의 해시. 코드가 바뀌면 끝난 조각도 다시 한다. */
const codeHash = (() => {
  const parts = [];
  for (const dir of [HERE, FACTORY_DIR]) for (const name of readdirSync(dir).filter(n => /\.(m?js|json)$/.test(n)).sort()) if (!/^(selftest|namsan)\.|^(facade-skin|finish-library|baked)\.js$|^wall-look\.json$/.test(name)) parts.push(name + readFileSync(join(dir, name)).length + hash12(readFileSync(join(dir, name))));
  return hash12(Buffer.from(parts.join('|')));
})();

/** 조각의 건물 목록(sourceId로 묶음). 이 조각 소속(대조표에 있는 건물)만 검증한다. */
export async function verifyTile(tile, { out = OUT, overrides, only, limit, force, factsHash, log = () => {} } = {}) {
  const t0 = Date.now();
  const loaded = loadScene(tile);
  if (loaded.error) return { tile, error: loaded.error };
  const { facts, shape, over, inputs } = loadTileInputs(tile, { overrides });
  Object.assign(inputs, { thresholds: thresholdsHash, code: codeHash, ...(factsHash ? { factsHash } : {}) });
  inputs.layers = loaded.layers;
  const partial = Boolean(only || limit), reportPath = join(out, `${tile}.json.gz`), fixedPath = join(out, `${tile}.fixed.json.gz`);
  const previous = readIfExists(reportPath);
  if (previous && partial !== Boolean(previous.partial)) throw new Error('부분 검사와 전체 검사를 같은 폴더에 기록할 수 없다 ' + tile);
  const k = await useKit();
  const bySource = new Map();
  for (const list of [loaded.scene.structures.buildings, loaded.scene.edge?.buildings ?? []]) for (const item of list) {
    if (!bySource.has(item.sourceId)) bySource.set(item.sourceId, []);
    if (!bySource.get(item.sourceId).some(x => x.id === item.id)) bySource.get(item.sourceId).push(item);
  }
  const landmarks = loadLandmarks();
  const useRows = new Map((readIfExists(join(F, 'run', 'use', `${tile}.json`)) ?? []).map(row => [row.key, row]));
  const buildings = {}, fixedSettings = {}, counts = { total: 0, 통과: 0, '뒤로 보냄': 0, by: { auto: 0, settings: 0, model: 0 }, returnedToFacts: 0, fixed: 0, noMesh: 0, fail: {}, skipped: {}, searching: { 층수: 0, 높이: 0, 지붕: 0 }, owners: {}, unexplained: 0, landmarks: { total: 0, auto: 0 } };
  // 건물마다 들어간 값(대조표, 설정, 지도 도형, 명소, 사용 기록, 코드)의 지문을 적어 두고, 지문이 그대로인 건물은 앞 결과를 그대로 쓴다: 바뀐 건물만 다시 조립한다.
  const before = force ? null : previous, corrections = before ? readIfExists(fixedPath) : null;
  const beforeFixed = corrections?.inputs?.[`verify/${tile}`] === fileHash(reportPath) ? corrections?.buildings : null;
  let reused = 0;
  const keys = Object.keys(facts.buildings).sort().slice(0, limit ?? Infinity);
  for (const key of keys) {
    if (only && !only.has(key)) continue;
    const entry = facts.buildings[key];
    const auto = shape?.buildings?.[key] ?? null;
    const o = over?.buildings?.[key];
    const settings = o ? (({ o: _, ...rest }) => rest)(auto ? mergeSettings(auto, o) : o) : auto;
    const job = { key, tile, entry, modelsOut: join(out, 'models'), items: bySource.get(key) ?? [], settings, override: o?.o === 1, landmark: landmarks.get(key) ?? null, judged: loadJudged().get(landmarks.get(key)?.id) === true, use: useRows.get(key) ?? null,
      registered: (() => { const m = k.modelRegistry.get(key); return m ? (m.id ?? `code:${m.module ?? 'registry'}/${m.name ?? key}`) : null; })() };
    for (const f of expectedOf(entry, settings).searching) counts.searching[{ floors: '층수', height: '높이', roof: '지붕' }[f]]++;
    const sig = hash12(Buffer.from(JSON.stringify([codeHash, thresholdsHash, entry, settings, job.override, job.landmark, job.judged, job.use ?? null, job.registered, job.items])));
    const same = before?.buildings?.[key];
    // 고친 설정도 실제 파일에서 해시를 확인한다. 모형은 같은 번호라도 부품을 바꿀 수 있어 다시 조립한다.
    if (same?.sig === sig && same.state === '통과' && same.by !== 'model' && !job.registered && !job.landmark &&
        !Object.values(same.checks).some(check => check?.ok === false) &&
        (same.correction ? beforeFixed?.[key] && same.correction === hash12(canonical(beforeFixed[key])) : !beforeFixed?.[key])) {
      buildings[key] = same;
      if (same.correction) fixedSettings[key] = beforeFixed[key];
      reused++; continue;
    }
    let result;
    try { result = await verifyBuilding(job); } catch (error) { result = { by: 'auto', checks: { V6: { ok: false, value: null, want: 0, why: '검증 중 오류: ' + String(error?.message ?? error).slice(0, 160) } }, parts: [], triangles: 0, attempts: [], state: '뒤로 보냄' }; counts.noMesh++; }
    counts.total++; counts[result.state]++; counts.by[result.by]++;
    if (result.returned === 'facts') counts.returnedToFacts++;
    if (result.state === '뒤로 보냄' && result.returned !== 'facts') {
      // 뒤로 보낸 건물은 확인마다 세 번 시도했거나 담당 모듈이 고칠 일로 이유와 담당이 적혀 있어야 한다.
      const list = result.blocked ?? [];
      if (!list.length || list.some(b => b.attempts < thresholds.attempts.sameReasonLimit && !b.handoff)) counts.unexplained++;
      for (const b of list) { const o = counts.owners[b.owner] ??= {}; o[b.check] = (o[b.check] ?? 0) + 1; }
    }
    if (result.fixed && result.state === '통과') { counts.fixed++; fixedSettings[key] = result.fixed; }
    for (const [id, c] of Object.entries(result.checks)) { if (c?.ok === false) counts.fail[id] = (counts.fail[id] ?? 0) + 1; if (c?.ok === null) counts.skipped[id] = (counts.skipped[id] ?? 0) + 1; }
    if (job.landmark && ['building', 'gate'].includes(job.landmark.kind)) { counts.landmarks.total++; if (result.by === 'auto') counts.landmarks.auto++; }
    const { fixed, best, ...rest } = result;
    rest.sig = sig;
    if (fixedSettings[key]) rest.correction = hash12(canonical(fixedSettings[key]));
    if (result.fingerprint) rest.fingerprint = result.fingerprint;
    buildings[key] = rest;
  }
  const file = { v: 1, tile, inputs, partial, buildings };
  const hash = writeJson(reportPath, file);
  if (Object.keys(fixedSettings).length) writeJson(fixedPath, { v: 1, tile, inputs: { [`verify/${tile}`]: hash }, buildings: fixedSettings });
  else rmSync(fixedPath, { force: true });
  const made = counts.total, all = summarize(file);
  Object.assign(counts, all, { fixed: Object.keys(fixedSettings).length, searching: counts.searching });
  const seconds = +((Date.now() - t0) / 1000).toFixed(1);
  log(`${tile}  건물 ${counts.total}(새로 ${made}, 그대로 ${reused})  통과 ${counts.통과}  뒤로 보냄 ${counts['뒤로 보냄']}  고침 ${counts.fixed}  ${seconds}초`);
  const fingerprints = Object.entries(buildings).filter(([, b]) => b.fingerprint).map(([key, b]) => [key, b.fingerprint]);
  return { tile, hash, seconds, counts, fingerprints, ...(only ? { keys: Object.keys(buildings) } : {}) };
}

/** 끝난 조각 파일에서 합계를 다시 센다(건너뛴 조각도 summary에 들어가게). */
function summarize(file) {
  const counts = { total: 0, 통과: 0, '뒤로 보냄': 0, by: { auto: 0, settings: 0, model: 0 }, returnedToFacts: 0, fixed: 0, noMesh: 0, fail: {}, skipped: {}, searching: { 층수: 0, 높이: 0, 지붕: 0 }, owners: {}, unexplained: 0, landmarks: { total: 0, auto: 0 } };
  const landmarks = loadLandmarks();
  for (const [key, b] of Object.entries(file.buildings)) {
    counts.total++; counts[b.state]++; counts.by[b.by]++;
    if (b.returned === 'facts') counts.returnedToFacts++;
    if (b.state === '뒤로 보냄' && b.returned !== 'facts') {
      const list = b.blocked ?? [];
      if (!list.length || list.some(x => x.attempts < thresholds.attempts.sameReasonLimit && !x.handoff)) counts.unexplained++;
      for (const x of list) { const o = counts.owners[x.owner] ??= {}; o[x.check] = (o[x.check] ?? 0) + 1; }
    }
    for (const [id, c] of Object.entries(b.checks)) { if (c?.ok === false) counts.fail[id] = (counts.fail[id] ?? 0) + 1; if (c?.ok === null) counts.skipped[id] = (counts.skipped[id] ?? 0) + 1; }
    const lm = landmarks.get(key);
    if (lm && ['building', 'gate'].includes(lm.kind)) { counts.landmarks.total++; if (b.by === 'auto') counts.landmarks.auto++; }
  }
  return counts;
}
