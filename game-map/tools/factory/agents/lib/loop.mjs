// 한 바퀴(설계 10.6): 장부 검사 → 자료 확인 → 만들기 → 같은 방향으로 찍기 → 실물 사진과 나란히 → 다른 호출이 판정 → 틀린 이유를 넣어 다시.
// 설정으로 세 번, 부품 모형으로 세 번. 같은 이유로 세 번 틀리면 가장 많이 맞은 모습을 발행 대상으로 두고 이유를 적어 뒤로 보낸다.
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { callClaude, CallError, readCalls } from './claude.mjs';
import { capture, writeCaptureInput } from './capture.mjs';
import { sha256 } from './docs.mjs';
import { tilesOf, writeCompare } from './compare.mjs';
import { gate, loadDossier, writeOrders } from './ledger.mjs';
import { hash12, loadContract, writeAutoPub, writeRoundPub } from './localpub.mjs';
import { AGENTS, CACHE, F, OUT, locate } from './paths.mjs';
import { judgePrompt, makeModelPrompt, makeSettingsPrompt } from './prompts.mjs';
import { decide, judgementRow, landmarkDir, readState, writeJudgement, writeState } from './records.mjs';
import { JUDGE, MAKE_MODEL, MAKE_MODEL2, MAKE_SETTINGS } from './schemas.mjs';
import { MIN_CUES, cameraFor, findLandmark, locateBuilding, rankOf, usablePhotos, wallsOf } from './subject.mjs';
import { readFloorReferences, floorText } from './floor.mjs';
import { compareFromRound, runModelRound, toolchain } from './model2.mjs';
import { findExisting, loadInventory, verdictFrom, writeVerdict } from './existing.mjs';

export const zoneTiles = zone => {
  const file = join(CACHE, 'seoul/places', `${zone}-landmarks.json`);
  const [x0, x1, z0, z1] = JSON.parse(readFileSync(file, 'utf8')).tiles;
  const out = [];
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) out.push(`${x}_${z}`);
  return out;
};

const hashOf = value => hash12(Buffer.from(JSON.stringify(value)));
export { hashOf };

/** 사진을 긴 변 1600px JPEG로 작업 폴더에 둔다(원본 파일은 그대로, 해시는 원본의 것). */
async function stagePhotos(dir, photos) {
  mkdirSync(join(dir, 'photos'), { recursive: true });
  const files = [];
  for (const photo of photos) {
    const target = join(dir, 'photos', `${photo.id}.jpg`);
    await sharp(photo.path).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toFile(target);
    files.push({ name: `photos/${photo.id}.jpg`, sha256: photo.sha256 ?? sha256(readFileSync(photo.path)) });
    // 점의 화소 좌표를 읽을 수 있게 원본 화소 눈금(100화소마다 선과 숫자)을 얹은 그림을 함께 둔다.
    const meta = await sharp(photo.path).rotate().metadata(), scale = Math.min(1, 1600 / Math.max(meta.width, meta.height));
    const w = Math.round(meta.width * scale), h = Math.round(meta.height * scale), step = Math.max(100, Math.round(100 / scale / 100) * 100);
    const lines = [];
    for (let x = step; x < meta.width; x += step) lines.push(`<line x1="${x * scale}" y1="0" x2="${x * scale}" y2="${h}" stroke="#ff0" stroke-opacity=".55"/><text x="${x * scale + 3}" y="14" font-size="13" fill="#ff0">${x}</text>`);
    for (let y = step; y < meta.height; y += step) lines.push(`<line x1="0" y1="${y * scale}" x2="${w}" y2="${y * scale}" stroke="#0ff" stroke-opacity=".55"/><text x="3" y="${y * scale - 3}" font-size="13" fill="#0ff">${y}</text>`);
    await sharp(target).composite([{ input: Buffer.from(`<svg width="${w}" height="${h}">${lines.join('')}</svg>`) }]).jpeg({ quality: 88 }).toFile(join(dir, 'photos', `${photo.id}-grid.jpg`));
    files.push({ name: `photos/${photo.id}-grid.jpg`, sha256: sha256(readFileSync(join(dir, 'photos', `${photo.id}-grid.jpg`))), note: `원본 ${meta.width}x${meta.height} 화소 눈금` });
  }
  return files;
}

const fileRefs = (dir, names) => names.filter(name => existsSync(join(dir, name))).map(name => ({ name, sha256: sha256(readFileSync(join(dir, name))) }));

/** 틀린 항목을 다음 지시문에 넣는 글자로. */
export const feedbackOf = (judged, extra = []) => [...extra, ...(judged?.output?.items ?? []).filter(i => !i.ok).map(({ item, photo, ours, change }) => ({ item, photo, ours, change })),
  ...(judged?.output?.sameBuilding?.ok === false ? [{ item: '같은 건물', photo: judged.output.sameBuilding.seen, ours: '', change: '사진 속 건물이 이 명소가 아니다' }] : [])];

/** 정해진 시간이 지난 호출 오류를 한 번 더 시도하지 않고 상태에 남긴다. */
function stopFor(error, state, id) {
  if (error instanceof CallError && ['usage-limit', 'window', 'budget'].includes(error.kind)) {
    state.status = error.kind === 'budget' ? 'budget' : 'waiting';
    state.resumeAt = error.resumeAt ?? null; state.reason = error.message;
    writeState(id, state);
    return true;
  }
  return false;
}

/**
 * 명소 한 곳의 한 바퀴. 반환: {status: passed | deferred | orders | no-photo | waiting | budget | error, ...}
 * opts: {config, zone, budget, noCapture}
 */
export async function lap(id, opts) {
  const { config, zone, budget } = opts, limits = config.limits;
  const state = readState(id);
  state.zone = zone; state.startedAt ??= new Date().toISOString();
  if (MIN_CUES !== 2) state.relaxedCues = MIN_CUES;
  if (process.env.LQ_DOSSIER) state.dossierFrom = process.env.LQ_DOSSIER;
  if (process.env.LQ_INVENTORY) state.inventoryFrom = process.env.LQ_INVENTORY;
  const entry = findLandmark(id);
  const rank = rankOf(entry);
  state.rank = rank; state.laps = (state.laps ?? 0) + 1; delete state.resumeAt;
  // 3순위: 자동 설정과 이름 간판. 에이전트를 부르지 않는다.
  if (rank === 3) { Object.assign(state, { status: 'auto', reason: '3순위는 자동 설정과 이름 간판(shape)으로 둔다. 호출 없음' }); writeState(id, state); return state; }
  // 1. 건물 장부: 빈칸이나 반려가 있으면 만들기를 부르지 않고 작업 지시로 되돌린다.
  const dossier = loadDossier(zone);
  const ledger = dossier?.items?.find(item => item.id === id);
  const checked = dossier ? gate(ledger) : { ok: false, orders: [{ source: '(전체)', kind: 'blank', why: `건물 장부 파일이 없다(F/landmarks/dossier/${zone}.json)`, to: 'landmarks' }], blanks: 1, rejected: 0 };
  // must: 명소는 걸러지지 않는다. 장부의 빈칸은 작업 지시로 남기고 있는 자료로 만든다.
  if (!checked.ok && opts.must) state.ordersOpen = writeOrders(id, zone, checked, '건물 장부에 빈칸이나 반려가 있다(있는 자료로 먼저 만든다)');
  if (!checked.ok && !opts.must) {
    const file = writeOrders(id, zone, checked, '건물 장부에 빈칸이나 반려가 있다');
    Object.assign(state, { status: 'orders', reason: `작업 지시 ${checked.orders.length}건(빈칸 ${checked.blanks}, 반려 ${checked.rejected})`, orders: file });
    writeState(id, state);
    return state;
  }
  // 2. 사진
  let photos = usablePhotos(id);
  // 폴백: 거리 사진이 없는 명소는 항공 사진(윤곽·지붕·둘레)과 대조표의 높이·층수·용도·구조로 만든다. 사진이 들어오면 같은 명소를 다시 만든다.
  if (!photos.length && opts.must) {
    const spot = locateBuilding(entry, zoneTiles(zone)), file = join(landmarkDir(id), 'aerial.png');
    mkdirSync(landmarkDir(id), { recursive: true });
    if (spot && !existsSync(file)) { const done = spawnSync(process.env.LQ_AERIAL_PY ?? join(F, 'venvs/venv-sources/bin/python'), [join(AGENTS, '../models/aerial.py'), zone, spot.key, file, '--cache', F], { encoding: 'utf8' }); if (done.status) console.error('항공 사진 자르기 실패', id, done.stderr.slice(-300)); }
    if (existsSync(file)) { photos = [{ id: 'aerial', landmark: id, path: file, file, faces: ['roof'], note: '항공 사진. 거리 사진은 없다' }]; state.from = 'aerial'; }
  }
  if (!photos.length) { Object.assign(state, { status: 'no-photo', reason: '쓸 수 있는 사진이 없다(사진 없음 대기열)' }); writeState(id, state); return state; }
  // 3. 건물
  const tiles = zoneTiles(zone);
  const where = locateBuilding(entry, tiles);
  if (!where) { Object.assign(state, { status: 'error', reason: '대조표에서 건물을 찾지 못했다' }); writeState(id, state); return state; }
  const faces = [...new Set(photos.flatMap(p => p.faces ?? []))];
  // 안 보이는 면은 같은 건물의 보이는 면과 자료(대장 구조·층수, 지붕은 항공 사진)로 정하고 그 면은 `사진 없음`으로 적는다.
  state.noPhotoFaces = entry.needs.filter(face => !faces.includes(face));
  const contract = await loadContract();
  const autoPub = await writeAutoPub(zone, tiles);
  // 22절 첫 단계: 기존 모형이 있으면 정본·사진 대조를 먼저 돌려 그대로 쓸지, 틀린 부위만 고칠지, 새로 만들지 정한다.
  const inventory = loadInventory();
  if (!inventory) {
    const orders = { orders: [{ source: 'revive/inventory.json', kind: 'blank', why: '기존 모형 장부가 없어 이 건물에 기존 모형이 있는지 알 수 없다', to: 'revive' }], blanks: 1, rejected: 0 };
    Object.assign(state, { status: 'orders', reason: '기존 모형 장부(inventory.json)가 없다', orders: writeOrders(id, zone, orders, '설계 22절: 기존 모형 확인이 만들기보다 먼저다') });
    writeState(id, state); return state;
  }
  const existing = findExisting(inventory, entry, where);
  state.existing = existing.map(item => ({ name: item.names[0], from: item.source ?? item.from ?? null }));
  let existingFeedback = [], existingInfo = null;
  if (!existing.length) {
    if (!state.existingChecked) { writeVerdict({ landmark: id, model: null, key: where.key, verdict: '기존 모형 없음', reason: `inventory.json ${inventory.items.length}건 가운데 건물키·이름이 같은 모형 0건`, inventory: inventory.path }); state.existingChecked = '기존 모형 없음'; }
  } else if (!state.existingChecked && existing.every(item => item.verdict === '새로')) {
    // revive의 장부가 이미 새로 만들라고 판정했다(정본·사진 대조에서 절반 넘게 틀림).
    state.existingChecked = '새로'; state.existingWrong = []; state.existingFeedback = [];
    for (const item of existing) writeVerdict({ landmark: id, model: item.names[0], key: where.key, source: item.source ?? item.from ?? null, verdict: '새로', reason: '인벤토리 판정', inventory: inventory.path });
  } else if (!state.existingChecked && existing.every(item => item.verdict === '그대로' && item.photo)) {
    // 사진 대조와 광주 비교까지 끝난 '그대로'만 다시 돌리지 않는다. '정본 일치, 사진 대기'는 아래에서 사진 대조부터 돌린다.
    state.existingChecked = '그대로';
    for (const item of existing) writeVerdict({ landmark: id, model: item.names[0], key: where.key, source: item.source ?? item.from ?? null, verdict: '그대로', reason: '인벤토리 판정(사진 대조와 광주 비교 끝남)', photo: item.photo, commit: item.commit ?? null, inventory: inventory.path });
    Object.assign(state, { status: 'passed', passedAt: new Date().toISOString(), final: { existing: existing[0].names[0], stage: 'existing', photo: existing[0].photo } });
    mkdirSync(join(OUT, 'final'), { recursive: true });
    writeFileSync(join(OUT, 'final', `${id}.json`), JSON.stringify({ v: 1, id, key: where.key, tile: where.tile, stage: 'existing', existing: existing[0].names[0], photo: existing[0].photo, commit: existing[0].commit ?? null }, null, 1));
    writeState(id, state); return state;
  } else if (!state.existingChecked) {
    const checked = await checkExisting({ config, zone, id, entry, where, photos, autoPub, budget, limits });
    if (checked.stop) { if (stopFor(checked.error, state, id)) return state; Object.assign(state, { status: 'error', reason: `기존 모형 점검 실패: ${checked.error.message}` }); writeState(id, state); return state; }
    state.existingChecked = checked.verdict;
    for (const item of existing) writeVerdict({ landmark: id, model: item.names[0], key: where.key, source: item.source ?? item.from ?? null, verdict: checked.verdict, wrong: checked.wrong, total: checked.total, share: checked.share ?? 0, cameraGuess: checked.cameraGuess, judge: checked.judge, compare: checked.compare, inventory: inventory.path });
    state.existingFeedback = checked.feedback; state.existingWrong = checked.wrong;
    if (checked.verdict === '그대로') {
      Object.assign(state, { status: 'passed', passedAt: new Date().toISOString(), final: { existing: existing[0].names[0], judge: checked.judge, stage: 'existing' } });
      mkdirSync(join(OUT, 'final'), { recursive: true });
      writeFileSync(join(OUT, 'final', `${id}.json`), JSON.stringify({ v: 1, id, key: where.key, tile: where.tile, stage: 'existing', existing: existing[0].names[0], judge: checked.judge, compare: checked.compare }, null, 1));
      writeState(id, state); return state;
    }
  }
  if (existing.length && state.existingChecked && state.existingChecked !== '그대로') {
    existingInfo = { models: state.existing, verdict: state.existingChecked, wrong: state.existingWrong ?? [], note: state.existingChecked === '고쳐서' ? '틀린 부위만 고친다. 맞는 부위는 그대로 둔다.' : '틀린 항목이 절반을 넘어 새로 만든다.' };
    existingFeedback = state.existingFeedback ?? [];
  }
  const base = { landmark: entry, facts: where.facts, auto: where.shape ?? {}, photos, ledger, faces, existing: existingInfo, walls: wallsOf(zone, where), noPhotoFaces: state.noPhotoFaces };
  state.building = { key: where.key, tile: where.tile };
  let previous = state.carry?.previous ?? null, feedback = state.carry?.feedback ?? existingFeedback, comparePrev = state.carry?.comparePrev ?? null;

  const runStage = async (stage, rounds) => {
    for (let round = opts.round ?? 1; round <= (opts.round ?? rounds); round++) {
      const label = `${id} ${stage} ${round}`, roundDir = join(landmarkDir(id), `${stage}-${round}`);
      mkdirSync(roundDir, { recursive: true });
      const row = { stage, round, startedAt: new Date().toISOString() };
      state.rounds.push(row);
      // 같은 회차를 이어 한다: 만든 결과가 있고 판정이 아직 없으면 만들기를 다시 부르지 않는다.
      const metaFile = join(roundDir, 'make-meta.json'), outFile = join(roundDir, 'make-out.json');
      let made = null;
      if (existsSync(metaFile) && existsSync(outFile) && !existsSync(join(roundDir, 'judge-out.json'))) made = { id: JSON.parse(readFileSync(metaFile, 'utf8')).id, output: JSON.parse(readFileSync(outFile, 'utf8')) };
      // 만들기: 작업 폴더에는 사진, 대조표, 지난 비교 그림만 둔다.
      const work = join(tmpdir(), `lq-agents-${randomUUID()}`);
      const files = await stagePhotos(work, photos);
      writeFileSync(join(work, 'facts.json'), JSON.stringify(where.facts, null, 1));
      if (comparePrev) { mkdirSync(join(work, 'previous'), { recursive: true }); copyFileSync(comparePrev, join(work, 'previous/compare.jpg')); if (state.carry?.compareFull && existsSync(state.carry.compareFull)) copyFileSync(state.carry.compareFull, join(work, 'previous/side-by-side.jpg')); }
      const useTools = stage === 'model' && Boolean(toolchain());
      const prompt = stage === 'settings' ? makeSettingsPrompt(config, { ...base, feedback, previous }) : makeModelPrompt(config, { ...base, feedback, previous, model2: useTools });
      try {
        if (!made) made = await callClaude({ role: `make-${stage}`, model: config.models[`make-${stage}`], schema: stage === 'settings' ? MAKE_SETTINGS : useTools ? MAKE_MODEL2 : MAKE_MODEL, tools: config.tools[`make-${stage}`], prompt: prompt.text, cwd: work, limits, budget, label, docs: prompt.docs, files: [...files, ...fileRefs(work, ['facts.json', 'previous/compare.jpg'])], context: { landmark: id, zone, stage, round } });
      } catch (error) {
        rmSync(work, { recursive: true, force: true });
        if (stopFor(error, state, id)) return { stop: true };
        row.error = `${error.kind ?? 'error'}: ${error.message}`; row.failed = true; feedback = [{ item: '출력 형식', photo: '', ours: '', change: `지난 호출이 실패했다(${row.error}). 형식을 지켜 다시 낸다.` }];
        writeState(id, state); continue;
      }
      rmSync(work, { recursive: true, force: true });
      row.maker = made.id; writeFileSync(join(roundDir, 'make-out.json'), JSON.stringify(made.output, null, 1)); writeFileSync(metaFile, JSON.stringify({ id: made.id }));
      // 검사: 설정은 1.6 검사를 통과해야 찍는다. 모형은 10.5 검사.
      let settings = made.output.settings;
      if (stage === 'settings') {
        const merged = contract.mergeSettings(where.shape ?? {}, settings ?? {});
        const verdict = contract.checkSettings(merged);
        if (!verdict.ok) {
          row.invalid = verdict.errors.slice(0, 8);
          feedback = [{ item: '설정 검사', photo: '', ours: '', change: `설계 1.6 검사에서 거절: ${verdict.errors.slice(0, 8).map(e => `${e.path || '(전체)'} ${e.code}`).join(', ')}. 정의된 항목과 범위만 쓴다.` }];
          previous = settings; writeState(id, state); continue;
        }
        settings = contract.normalizeSettings(settings);
      }
      row.settingsHash = hashOf(stage === 'settings' ? settings : made.output.model);
      previous = stage === 'settings' ? settings : made.output.model;
      // 단계 나누기(조정자 지시): 전부 한 번씩 만들기(make) → 완성판에서 한 번에 촬영(capture) → 한 번에 판정(judge) → 고칠 목록으로 한 번에 수정(make, 다음 회차).
      if (opts.phase === 'make') { row.phase = 'made'; state.status = 'made'; writeState(id, state); return { phase: 'made' }; }
      if (opts.noCapture) { writeState(id, state); continue; }
      let withCamera, compare;
      if (useTools) {
        // 명소 모형 방식: 사진 점으로 카메라를 풀고 독립 장면에서 같은 화각으로 찍어 나란히·반투명 겹침 그림을 만든다.
        const ran = await runModelRound({ config, dir: join(roundDir, 'tool'), made: made.output, photos, timeoutMinutes: config.capture.closeupsTimeoutMinutes });
        if (ran.failed) { row.error = ran.failed.slice(0, 300); row.failed = true; feedback = [{ item: '카메라 풀기·찍기', photo: '', ours: '', change: `도구가 그림을 내지 못했다: ${ran.failed.slice(0, 300)}. 점(shots[].points)을 10~14개, 깊이가 다른 두 면에서 3개 이상씩 다시 고르고 모형 JSON을 지킨다.` }]; writeState(id, state); continue; }
        row.solved = ran.solved;
        withCamera = made.output.shots.map(shot => ({ ...(photos.find(p => p.id === shot.photo || String(p.id).startsWith(shot.photo)) ?? photos[0]), camera: shot.start }));
        compare = await compareFromRound({ out: ran.out, shots: ran.shots, dir: join(roundDir, 'compare') });
      } else {
        // 같은 방향으로 찍기
        const cameras = made.output.cameras ?? [];
        withCamera = photos.map(photo => ({ ...photo, camera: cameraFor(cameras, photo) ?? photo.camera })).filter(photo => photo.camera);
        if (!withCamera.length) { row.error = '사진의 카메라 값이 없다'; row.failed = true; feedback = [{ item: '카메라 값', photo: '', ours: '', change: '사진마다 카메라 값을 낸다(photo는 사진 번호)' }]; writeState(id, state); continue; }
        const height = (stage === 'settings' ? settings.facts?.heightM : null) ?? where.facts.height?.use ?? 20;
        const front = withCamera[0].camera.bearing;
        const pub = join(roundDir, 'pub');
        const models = stage === 'model' ? { [row.settingsHash]: made.output.model } : {};
        await writeRoundPub({ zone, dir: pub, tile: where.tile, override: { [where.key]: stage === 'settings' ? settings : { ...(settings ?? {}), model: { id: `parts:${row.settingsHash}` } } }, models, autoPub });
        const list = writeCaptureInput({ dir: join(roundDir, 'input'), landmark: entry, height, front, reach: 10, photos: withCamera.map(p => ({ path: p.path, camera: p.camera, credit: p.credit, title: p.title })) });
        const sheetFile = join(roundDir, 'shots', `${id}-photo-0.jpg`);
        const shot = existsSync(sheetFile) ? { code: 0, result: JSON.parse(readFileSync(join(roundDir, 'shots', 'result.json'), 'utf8')), log: '' } : await capture({ listFile: list, settingsDir: pub, outDir: join(roundDir, 'shots'), id, timeoutMinutes: config.capture.closeupsTimeoutMinutes });
        row.captureFailures = shot.result.failures?.length ?? 0;
        const sheet = join(roundDir, 'shots', `${id}-photo-0.jpg`);
        if (!existsSync(sheet)) { row.error = `비교 시트가 없다(종료 ${shot.code})`; row.failed = true; row.captureLog = shot.log.slice(-600); feedback = []; writeState(id, state); continue; }
        if ((shot.result.failures ?? []).filter(f => /가림|설 자리|어긋남/.test(f)).length >= 6) { row.error = `우리 화면 칸이 모두 비었다: ${shot.result.failures[0]}`; row.failed = true; feedback = []; row.captureLog = (shot.log ?? '').slice(-800); writeState(id, state); continue; }
        const parts = await tilesOf(sheet);
        compare = await writeCompare(join(roundDir, 'compare'), parts);
      }
      comparePrev = compare.blend?.file ?? compare.compare.file;
      // 판정: 새 폴더에 비교 그림만. 만든 쪽의 설명은 넣지 않는다.
      if (opts.phase === 'capture') { row.phase = 'captured'; row.compare = compare.compare.file; row.blend = compare.blend?.file; state.status = 'captured'; state.carry = { ...(state.carry ?? {}), compareFull: compare.compare.file }; writeState(id, state); return { phase: 'captured' }; }
      const judged = await judgeImages({ config, budget, entry, facts: where.facts, photos: withCamera, compare, label: `${label} 판정`, context: { landmark: id, zone, stage, round }, limits });
      if (judged.stop) {
        if (stopFor(judged.error, state, id)) return { stop: true };
        row.error = `판정 호출 실패 ${judged.error.kind}: ${judged.error.message}`; row.failed = true; feedback = []; writeState(id, state); continue;
      }
      const decided = decide(judged.output);
      row.judge = judged.id; row.verdict = decided.verdict; row.reasons = decided.reasons; row.okItems = judged.output.items.filter(i => i.ok).length;
      writeJudgement(judgementRow({ landmark: id, zone, compare, settings: row.settingsHash, maker: made.id, judge: judged.id, output: judged.output, decided, extra: { stage, round, trap: null } }));
      writeFileSync(join(roundDir, 'judge-out.json'), JSON.stringify(judged.output, null, 1));
      row.compare = compare.compare.file; row.ours = compare.ours.file; row.photo = compare.photo.file;
      if (!state.best || row.okItems > state.best.okItems) state.best = { stage, round, okItems: row.okItems, settingsHash: row.settingsHash, compare: row.compare, ours: row.ours, photo: row.photo, settings: stage === 'settings' ? settings : null, model: stage === 'model' ? made.output.model : null, cameras: withCamera.map(p => p.camera) };
      if (decided.verdict === 'pass' && stage === 'settings' && rank === 1) {
        // 1순위는 설정이 통과해도 전용 모형까지 통과해야 끝난다.
        state.settingsPassed = { stage, round, settingsHash: row.settingsHash, maker: made.id, judge: judged.id, at: new Date().toISOString() };
        state.best = { ...state.best, settings };
        writeState(id, state); return { done: true };
      }
      if (decided.verdict === 'pass') {
        Object.assign(state, { status: 'passed', passedAt: new Date().toISOString(), final: { stage, round, settingsHash: row.settingsHash, maker: made.id, judge: judged.id } });
        mkdirSync(join(OUT, 'final'), { recursive: true });
        writeFileSync(join(OUT, 'final', `${id}.json`), JSON.stringify({ v: 1, id, key: where.key, tile: where.tile, stage, settings: stage === 'settings' ? settings : null, model: stage === 'model' ? made.output.model : null, used: made.output.used, unused: made.output.unused, cameras: withCamera.map(p => p.camera), maker: made.id, judge: judged.id, compare: row.compare, ledger: { sources: ledger.sources.length } }, null, 1));
        writeState(id, state); return { done: true };
      }
      feedback = feedbackOf(judged);
      state.carry = { previous, feedback, comparePrev, compareFull: compare.compare.file };
      writeState(id, state);
    }
    return {};
  };

  // 설정으로 세 번. 2순위는 여기서 끝난다. 1순위는 부품 모형(전용 모형)까지 통과해야 끝난다.
  // 1순위 명소는 설정 단계를 돌리지 않고 바로 모형 단계로 간다(조정자 지시). 설정 단계는 2순위(사진이 있는 주요 건물)에만 쓴다.
  if (opts.phase && (rank === 1 || opts.stage === 'model')) { const done = await runStage('model', 1); if (done.stop) return state; if (state.status === 'passed') return state; if (done.phase) return state; Object.assign(state, { status: 'judged', reason: state.rounds.at(-1)?.verdict === 'fail' ? `회차 ${opts.round ?? 1} 판정 불합격: 고칠 목록이 carry에 있다` : state.reason }); writeState(id, state); return state; }
  const settingsRun = state.settingsPassed || opts.stage === 'model' || rank === 1 ? {} : await runStage('settings', Number(process.env.LQ_SETTINGS_ROUNDS ?? limits.settingsRounds));
  if (settingsRun.stop) return state;
  if (rank === 2 && opts.stage !== 'model') {
    if (state.status !== 'passed') Object.assign(state, { status: 'deferred', reason: `설정 ${limits.settingsRounds}번으로 통과하지 못했다. 가장 많이 맞은 모습: ${state.best ? `${state.best.stage} ${state.best.round}번째(${state.best.okItems}항목)` : '없음'}` });
    writeState(id, state); return state;
  }
  const settingsPassed = state.settingsPassed ?? null;
  if (mapDrawsParts(config)) {
    const modelRun = await runStage('model', Number(process.env.LQ_MODEL_ROUNDS ?? limits.modelRounds));
    if (modelRun.stop) return state;
    if (state.status === 'passed') return state;
    Object.assign(state, { status: 'queued', reason: `1순위: 부품 모형 ${limits.modelRounds}번으로 통과하지 못했다. 통과할 때까지 같은 순위를 되풀이한다(가장 많이 맞은 모습 ${state.best ? `${state.best.stage} ${state.best.round}번째 ${state.best.okItems}항목` : '없음'})` });
  } else {
    Object.assign(state, { status: 'queued', modelStage: '지도가 부품 모형(parts:<해시>)을 아직 그리지 않아 모형 판정을 찍을 수 없다', reason: `1순위는 전용 모형까지 통과해야 끝난다. 설정 단계는 ${settingsPassed ? '통과했다' : '통과하지 못했다'}. 지도가 부품 모형을 그리면 이어서 모형 단계를 돈다` });
  }
  writeState(id, state);
  return state;
}

/** 지도가 부품 모형을 그리는지. config.capture.partsModelsInMap이 "auto"이면 지도 코드에서 `parts:` 처리를 찾는다. */
export function mapDrawsParts(config) {
  const flag = config.capture.partsModelsInMap;
  if (flag === true || flag === false) return flag;
  try {
    const { path } = locate('game-map/src/mapped/building-settings.js');
    const root = join(path, '../..');
    return ['world-real/tile-world.js', 'world-real/building-use.js', 'mapped/building-settings.js'].some(file => /['"`]parts:|parts:\$\{|startsWith\(['"]parts:/.test(readFileSync(join(root, file), 'utf8')));
  } catch { return false; }
}

/** 판정 호출 하나. 새 작업 폴더에 비교 그림, 사진, 대조표만 둔다. */
export async function judgeImages({ config, budget, entry, facts, photos, compare, label, context, limits, against = 'photo' }) {
  const work = join(tmpdir(), `lq-agents-${randomUUID()}`);
  mkdirSync(work, { recursive: true });
  for (const [name, item] of [['compare.jpg', compare.compare], ['blend.jpg', compare.blend], ['photo.jpg', compare.photo], ['ours-day-near.jpg', compare.ours], ['ours-day-mid.jpg', compare.oursMid]]) copyFileSync(item.file, join(work, name));
  writeFileSync(join(work, 'facts.json'), JSON.stringify(facts, null, 1));
  const floorRefs = await readFloorReferences({ zone: context.zone });
  for (const extra of compare.extra ?? []) copyFileSync(extra.file, join(work, extra.name));
  floorRefs.images.forEach(image => copyFileSync(image.path, join(work, image.rel)));
  if (floorRefs.user) copyFileSync(floorRefs.user.path, join(work, 'user-dislike.png'));
  const images = [...(compare.extra ?? []).map(extra => ({ file: extra.name, what: extra.what })), { file: 'blend.jpg', what: '실물 사진 위에 우리 화면 한낮 근접을 반투명(50%)으로 겹친 그림. 어긋난 부위(밖으로 튀어나온 선, 빈 자리, 높이 차)가 겹침으로 드러난다' }, { file: 'compare.jpg', what: '위 줄 근접, 아래 줄 중거리. 왼쪽 실물 사진, 가운데 우리 화면 한낮, 오른쪽 우리 화면 노을' }, { file: 'photo.jpg', what: '실물 사진(근접 칸)' }, { file: 'ours-day-near.jpg', what: '우리 화면 한낮 근접' }, { file: 'ours-day-mid.jpg', what: '우리 화면 한낮 중거리' }];
  const prompt = judgePrompt(config, { floor: floorText(floorRefs), landmark: entry, facts, images, photos: photos.map(p => ({ id: p.id, title: p.title, credit: p.credit, takenOn: p.takenOn, faces: p.faces, camera: p.camera })), against });
  try {
    const out = await callClaude({ role: 'judge', model: config.models.judge, schema: JUDGE, tools: config.tools.judge, prompt: prompt.text, cwd: work, limits, budget, label, docs: prompt.docs, files: fileRefs(work, ['compare.jpg', 'blend.jpg', 'photo.jpg', 'ours-day-near.jpg', 'ours-day-mid.jpg', 'facts.json', ...(compare.extra ?? []).map(extra => extra.name), ...floorRefs.images.map(image => image.rel), ...(floorRefs.user ? ['user-dislike.png'] : [])]), context: { ...context, floorSources: floorRefs.images.flatMap(image => image.sources.map(source => ({ sheet: image.rel, ...source }))) } });
    return out;
  } catch (error) {
    if (error instanceof CallError) return { stop: true, error };
    throw error;
  } finally { rmSync(work, { recursive: true, force: true }); }
}

/** 기존 모형 점검(22절): 설정 덮어쓰기 없이 지금 지도가 그리는 모습을 사진과 같은 방향으로 찍어 판정한다. 광주 비교는 baseline이 같은 판정 함수로 더한다. */
export async function checkExisting({ config, zone, id, entry, where, photos, autoPub, budget, limits, publicDir }) {
  const roundDir = join(landmarkDir(id), 'existing');
  mkdirSync(roundDir, { recursive: true });
  const bearings = existsSync(join(OUT, 'photo-bearings.json')) ? JSON.parse(readFileSync(join(OUT, 'photo-bearings.json'), 'utf8')) : {};
  const height = where.facts.height?.use ?? 20;
  let guess = false;
  const withCamera = photos.slice(0, 2).map(photo => {
    const bearing = bearings[photo.sha256] ?? photo.camera?.bearing;
    if (bearing === undefined || bearing < 0) guess = true;
    const away = Math.max(45, height * 2.4), b = bearing ?? 180;
    return { ...photo, camera: photo.camera ?? { photo: photo.id, bearing: b, away, middleAway: away * 2, eye: 1.6, aim: height * .4, fov: 55 } };
  });
  const pub = join(roundDir, 'pub');
  await writeRoundPub({ zone, dir: pub, tile: where.tile, override: {}, autoPub });
  const list = writeCaptureInput({ dir: join(roundDir, 'input'), landmark: entry, height, front: withCamera[0].camera.bearing, reach: 10, photos: withCamera.map(p => ({ path: p.path, camera: p.camera, credit: p.credit, title: p.title })) });
  const shot = await capture({ listFile: list, settingsDir: pub, outDir: join(roundDir, 'shots'), id, timeoutMinutes: config.capture.closeupsTimeoutMinutes, publicDir });
  const sheet = join(roundDir, 'shots', `${id}-photo-0.jpg`);
  if (!existsSync(sheet)) return { stop: true, error: new CallError('failed', `비교 시트가 없다(종료 ${shot.code})`) };
  const compare = await writeCompare(join(roundDir, 'compare'), await tilesOf(sheet));
  const judged = await judgeImages({ config, budget, entry, facts: where.facts, photos: withCamera, compare, label: `${id} 기존 모형 점검`, context: { landmark: id, zone, stage: 'existing' }, limits });
  if (judged.stop) return judged;
  const decided = decide(judged.output);
  writeJudgement(judgementRow({ landmark: id, zone, compare, settings: 'existing', maker: null, judge: judged.id, output: judged.output, decided, extra: { stage: 'existing', trap: null } }));
  const outcome = verdictFrom({ ...judged.output, items: (judged.output.items ?? []).filter(i => !(guess && i.item === 'direction')) });
  return { ...outcome, cameraGuess: guess, judge: judged.id, compare: compare.compare.file, feedback: feedbackOf(judged) };
}
