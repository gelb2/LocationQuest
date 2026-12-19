// 찾기 역할(설계 10.3의 4·5·6·7단계): WebSearch·WebFetch만 가진 호출이 사진 주소를 찾으면, 프로그램이 landmarks의 download로 받고,
// 받은 사진마다 다른 호출(photo-check)이 같은 건물인지 열어 보고, 통과한 것만 landmarks 장부에 단계 순서대로 등록한다.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { callClaude } from './claude.mjs';
import { sha256 } from './docs.mjs';
import { F, OUT, AGENTS, locate } from './paths.mjs';
import { findPrompt, photoCheckPrompt } from './prompts.mjs';
import { FIND, PHOTO_CHECK, PHOTO_CHECKS } from './schemas.mjs';
import { findLandmark, neighborsOf, readJson } from './subject.mjs';
import { namesOtherBuilding, suspectOther } from './photoguard.mjs';
import { zoneTiles } from './loop.mjs';
import { existsSync } from 'node:fs';

/** 사진을 찍은 방위(건물에서 카메라 쪽)를 사진 해시로 적어 둔다. 기존 모형 점검이 사진과 같은 방향을 잡는 데 쓴다. */
function noteBearing(sha, bearing) {
  if (!sha || typeof bearing !== 'number' || bearing < 0) return;
  const file = join(OUT, 'photo-bearings.json'), now = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  now[sha] = bearing; mkdirSync(OUT, { recursive: true }); writeFileSync(file, JSON.stringify(now, null, 1));
}

function python(config, args, workFile) {
  const landmarks = join(locate('game-map/tools/factory/landmarks/ledger.py').root, 'game-map/tools/factory/landmarks');
  const done = spawnSync(config.python.replace(/^~/, process.env.HOME), [join(AGENTS, 'register_found.py'), landmarks, ...args, workFile], { encoding: 'utf8', env: { ...process.env, PYTHONPATH: landmarks }, maxBuffer: 64e6 });
  if (done.status !== 0) throw new Error(`register_found.py ${args[0]} 실패: ${(done.stderr || done.stdout).slice(-400)}`);
  return JSON.parse(done.stdout);
}

/** 이 명소의 빈 면에서 사진을 찾아 장부에 올린다. 돌려주는 값: {added, refused, searches, photos} */
export async function findPhotos({ config, zone, id, facts, faces, budget, searched = [], rejected = [] }) {
  const entry = findLandmark(id), limits = config.limits;
  const work = join(tmpdir(), `lq-agents-${randomUUID()}`);
  mkdirSync(work, { recursive: true });
  const prompt = findPrompt(config, { landmark: entry, facts, faces, searched, rejected, neighbors: neighborsOf({ key: id, facts }, zoneTiles(zone)) });
  let found;
  try { found = await callClaude({ role: 'find', model: config.models.find, schema: FIND, tools: config.tools.find, prompt: prompt.text, cwd: work, limits, budget, label: `${id} 찾기`, docs: prompt.docs, files: [], context: { landmark: id, zone } }); }
  finally { rmSync(work, { recursive: true, force: true }); }
  const job = join(tmpdir(), `lq-find-${randomUUID()}.json`);
  const clean = { landmark: id, searches: found.output.searches, photos: found.output.photos.slice(0, 4) };
  writeFileSync(job, JSON.stringify(clean));
  const downloaded = python(config, ['download'], job);
  // 받은 사진을 한 호출에 모아 열어 본다(찾은 호출과 다른 호출). 사진마다 파일 이름·제목에 다른 건물이 적혔는지는 프로그램이 따로 본다.
  const checked = await checkBatch({ config, entry, facts, zone, id, photos: downloaded.photos, budget, limits, finder: found.id, label: `${id} 사진 확인` });
  writeFileSync(job, JSON.stringify({ landmark: id, searches: clean.searches, photos: checked }));
  const registered = python(config, ['register'], job);
  rmSync(job, { force: true });
  return { finder: found.id, ...registered, photos: checked.map(p => ({ url: p.imageUrl, file: p.file, why: p.why, ok: p.check?.ok, cues: p.check?.cues, seen: p.check?.seen })) };
}

/** 이미 받은 사진 가운데 같은 건물 확인이 ok가 아닌 것을 지도 근거(둘레 건물)를 주고 다시 열어 본다. 결과는 장부에 고쳐 적는다. */
export async function recheckPhotos({ config, zone, id, facts, budget, only = null }) {
  const entry = findLandmark(id), limits = config.limits;
  const bundle = readJson(join(F, 'landmarks/references.json')), refs = (bundle.items ?? bundle).filter(r => r.landmark === id && r.file && !(r.sameBuilding?.ok && r.sightFirst !== false) && (!only || only.some(prefix => r.id.startsWith(prefix))));
  const neighbors = neighborsOf({ key: id, facts }, zoneTiles(zone)), updates = [];
  for (const ref of refs) {
    const dir = join(tmpdir(), `lq-agents-${randomUUID()}`);
    mkdirSync(dir, { recursive: true });
    await sharp(join(F, 'landmarks', ref.file)).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toFile(join(dir, 'photo.jpg'));
    const check = photoCheckPrompt(config, { landmark: entry, facts, neighbors, photo: { title: ref.title, credit: ref.credit, takenOn: ref.takenOn, pageUrl: ref.url, step: ref.step } });
    try {
      const out = await callClaude({ role: 'photo-check', model: config.models['photo-check'], schema: PHOTO_CHECK, tools: config.tools['photo-check'], prompt: check.text, cwd: dir, limits, budget, label: `${id} 사진 다시 확인 ${ref.sha256?.slice(0, 8)}`, docs: check.docs, files: [{ name: 'photo.jpg', sha256: ref.sha256 }], context: { landmark: id, zone, recheck: ref.id } });
      const other = namesOtherBuilding(ref, entry);
      updates.push({ id: ref.id, check: other ? { ...out.output, ok: false, seen: `파일 이름·제목에 다른 건물(${other.name})이 적혀 있어 통과시키지 않는다. ${out.output.seen}` } : out.output, checkCall: out.id });
      noteBearing(ref.sha256, out.output.bearing);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  const job = join(tmpdir(), `lq-find-${randomUUID()}.json`);
  writeFileSync(job, JSON.stringify({ landmark: id, updates }));
  const done = python(config, ['update'], job);
  rmSync(job, { force: true });
  return { ...done, checks: updates.map(u => ({ id: u.id, ok: u.check.ok, cues: u.check.cues, sightFirst: u.check.sightFirst, faces: u.check.faces })) };
}

export function runPython(config, command, payload) {
  const job = join(tmpdir(), `lq-find-${randomUUID()}.json`);
  writeFileSync(job, JSON.stringify(payload));
  try { return python(config, [command], job); } finally { rmSync(job, { force: true }); }
}

/** 사진 여러 장을 한 호출로 확인한다. 돌려주는 값: 사진 목록(받은 것은 check와 checkCall이 붙는다). */
export async function checkBatch({ config, entry, facts, zone, id, photos, budget, limits, finder, label, neighbors }) {
  const have = photos.filter(p => p.file);
  if (!have.length) return photos;
  const dir = join(tmpdir(), `lq-agents-${randomUUID()}`);
  mkdirSync(dir, { recursive: true });
  const files = [];
  try {
    for (const [n, photo] of have.entries()) {
      await sharp(join(F, 'landmarks', photo.file)).rotate().resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toFile(join(dir, `photo-${n + 1}.jpg`));
      files.push({ name: `photo-${n + 1}.jpg`, sha256: photo.sha256 });
    }
    const info = have.map((p, n) => ({ file: `photo-${n + 1}.jpg`, title: p.title, credit: p.credit, takenOn: p.takenOn, pageUrl: p.pageUrl ?? p.url, step: p.step }));
    const prompt = photoCheckPrompt(config, { landmark: entry, facts, neighbors: neighbors ?? neighborsOf({ key: id, facts }, zoneTiles(zone)), photos: info });
    const out = await callClaude({ role: 'photo-check', model: config.models['photo-check'], schema: PHOTO_CHECKS, tools: config.tools['photo-check'], prompt: prompt.text, cwd: dir, limits, budget, label, docs: prompt.docs, files, context: { landmark: id, zone, finder, batch: have.length } });
    const byFile = new Map(out.output.checks.map(c => [c.file, c]));
    return photos.map(photo => {
      if (!photo.file) return photo;
      const n = have.indexOf(photo) + 1, got = byFile.get(`photo-${n}.jpg`);
      if (!got) return { ...photo, why: '사진 확인 결과에 이 사진이 없다' };
      noteBearing(photo.sha256, got.bearing);
      const other = namesOtherBuilding({ title: photo.title, url: photo.pageUrl }, entry) ?? namesOtherBuilding({ title: photo.title, url: photo.imageUrl }, entry) ?? (suspectOther({ title: photo.title }, entry) ? { name: suspectOther({ title: photo.title }, entry).join(',') } : null);
      const { file, ...check } = got;
      return { ...photo, check: other ? { ...check, ok: false, seen: `파일 이름·제목에 다른 건물(${other.name})이 적혀 있어 통과시키지 않는다. ${check.seen}` } : check, checkCall: out.id };
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
