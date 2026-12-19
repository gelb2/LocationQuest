// 명소 모형 방식(models 담당, 평화의전당): 사진마다 보이는 부위와 치수표 → 부위별 메쉬 → 사진 점으로 카메라 풀기(solve.py) → 독립 장면에서 같은 화각으로 찍기(shoot.mjs)
// → 나란히·반투명 겹침(pair.py) → 어긋난 부위만 고침(되풀이) → 다른 호출이 판정. 도구는 models 담당의 `round.sh` 한 줄이다.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { sha256 } from './docs.mjs';
import { locate } from './paths.mjs';
import { loadDocs, renderDocs, docRefs } from './docs.mjs';
import { readFileSync } from 'node:fs';

const HEAVY = process.env.LQ_HEAVY ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/tools/factory/run/heavy.sh');

/** 도구가 있으면 {root, round}, 없으면 null. */
export function toolchain() {
  try { const found = locate('game-map/tools/factory/models/round.sh'); return { root: found.root, round: found.path, from: found.from }; } catch { return null; }
}

/** 한 바퀴: model.json과 points.json을 쓰고 round.sh를 돌려 출력 폴더의 그림을 낸다. */
export async function runModelRound({ config, dir, made, photos, timeoutMinutes = 25 }) {
  const tools = toolchain();
  if (!tools) throw new Error('명소 모형 도구(models/round.sh)가 없다');
  mkdirSync(dir, { recursive: true });
  const byId = new Map(photos.map(p => [p.id, p]));
  const shots = made.shots.map(shot => {
    const photo = byId.get(shot.photo) ?? photos.find(p => String(p.id).startsWith(shot.photo));
    return photo ? { name: shot.name, photo: photo.path, h: shot.h, start: shot.start, points: shot.points, sun: [-0.75, 0.75, 0.75], photoId: photo.id } : null;
  }).filter(Boolean);
  if (!shots.length) return { failed: '사진마다 카메라를 푸는 점(shots)이 없거나 사진 번호가 맞지 않는다' };
  writeFileSync(join(dir, 'model.json'), JSON.stringify({ model: made.model, outlines: made.outlines, year: made.year ?? null, use: made.use ?? null }, null, 1));
  writeFileSync(join(dir, 'points.json'), JSON.stringify(shots, null, 1));
  const out = join(dir, 'out');
  // 같은 회차를 이어 할 때: 그림이 이미 나와 있으면 도구를 다시 돌리지 않는다.
  if (existsSync(join(out, `${shots[0].name}-pair.jpg`))) return { out, shots: shots.map(s => s.name), solved: ['(이어 하기: 지난 그림을 그대로 씀)'], log: '', code: 0 };
  const child = spawn('bash', [tools.round, join(dir, 'model.json'), join(dir, 'points.json'), '-', out], { cwd: tools.root, env: { ...process.env, PYTHON: config.python.replace(/^~/, process.env.HOME), RUN: `bash ${HEAVY} browser` }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', d => log += d); child.stderr.on('data', d => log += d);
  const code = await new Promise(done => child.on('close', done));
  writeFileSync(join(dir, 'round.log'), log);
  const names = existsSync(out) ? readdirSync(out) : [];
  const first = shots[0].name;
  if (!names.includes(`${first}-pair.jpg`)) return { failed: `비교 그림이 없다(종료 ${code}): ${log.slice(-400)}`, log };
  const solved = log.split('\n').filter(line => /오차|eye/.test(line)).slice(0, 6);
  return { out, shots: shots.map(s => s.name), solved, log, code };
}

/** 판정에 넘길 그림 묶음: 나란히(compare), 반투명 겹침(blend), 사진(photo), 우리 화면(ours). */
export async function compareFromRound({ out, shots, dir }) {
  mkdirSync(dir, { recursive: true });
  const name = shots[0], mid = shots[1] ?? shots[0];
  const put = async (file, bytes) => { writeFileSync(join(dir, file), bytes); return { file: join(dir, file), sha256: sha256(bytes) }; };
  const jpg = path => sharp(path).jpeg({ quality: 88 }).toBuffer();
  const pair = await put('compare.jpg', await jpg(join(out, `${name}-pair.jpg`)));
  const blend = await put('blend.jpg', await jpg(join(out, `${name}-blend.jpg`)));
  const ours = await put('ours-day-near.jpg', await jpg(join(out, `${name}.png`)));
  const oursMid = await put('ours-day-mid.jpg', await jpg(join(out, `${mid}.png`)));
  const pairBuf = readFileSync(join(out, `${name}-pair.jpg`)), meta = await sharp(pairBuf).metadata();
  const photoBytes = await sharp(pairBuf).extract({ left: 0, top: 28, width: Math.floor((meta.width - 8) / 2), height: meta.height - 28 }).jpeg({ quality: 88 }).toBuffer();
  const photo = await put('photo.jpg', photoBytes);
  return { compare: pair, blend, photo, ours, oursMid, pairs: shots.map(s => join(out, `${s}-pair.jpg`)), blends: shots.map(s => join(out, `${s}-blend.jpg`)) };
}

/** 모형 만들기 지시문(명소 모형 방식). */
export function modelToolsDocs(config) { return loadDocs(config.docs.modelTools); }

/** 지도 화면(낮·해질녘)과 사진 한 장으로 판정 그림을 만든다: 사진 | 낮 | 해질녘 한 줄, 사진 위에 낮을 겹친 그림. */
export async function compareFromFiles({ photoFile, day, dusk, dir }) {
  mkdirSync(dir, { recursive: true });
  const W = 960, H = 600;
  const tile = file => sharp(file).resize(W, H, { fit: 'cover' }).jpeg({ quality: 90 }).toBuffer();
  const [p, d, e] = await Promise.all([tile(photoFile), tile(day), tile(dusk ?? day)]);
  const put = (file, bytes) => { writeFileSync(join(dir, file), bytes); return { file: join(dir, file), sha256: sha256(bytes) }; };
  const grid = await sharp({ create: { width: W * 3, height: H, channels: 3, background: '#111' } }).composite([{ input: p, left: 0, top: 0 }, { input: d, left: W, top: 0 }, { input: e, left: W * 2, top: 0 }]).png().toBuffer().then(buffer => sharp(buffer).resize({ width: 2400 }).jpeg({ quality: 88 }).toBuffer());
  const blend = await sharp(p).composite([{ input: await sharp(d).ensureAlpha(0.5).png().toBuffer() }]).jpeg({ quality: 88 }).toBuffer();
  return { compare: put('compare.jpg', grid), blend: put('blend.jpg', blend), photo: put('photo.jpg', p), ours: put('ours-day-near.jpg', d), oursMid: put('ours-day-mid.jpg', e) };
}
