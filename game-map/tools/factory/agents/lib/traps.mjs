// 판정자가 틀린 그림을 걸러내는지 확인한다(설계 20절 7번). 일부러 틀린 비교 그림(옆 건물 사진, 민무늬 벽, 한 층 모자란 건물)을 섞어 같은 판정자에게 보인다.
// 하나라도 합격시키면 그 실행의 판정은 무효다. 틀린 그림은 구역마다 trapsPerZone(2) 건 이상이고 이 실행기는 세 종류를 모두 낸다.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { capture, writeCaptureInput } from './capture.mjs';
import { retag, tilesOf, writeCompare } from './compare.mjs';
import { judgeImages, zoneTiles } from './loop.mjs';
import { writeAutoPub, writeRoundPub, loadContract } from './localpub.mjs';
import { F, OUT } from './paths.mjs';
import { decide, judgementRow, landmarkDir, writeJudgement } from './records.mjs';
import { findLandmark, loadList, locateBuilding, readJson, usablePhotos } from './subject.mjs';

export const TRAP_KINDS = ['neighbor-photo', 'plain-wall', 'one-floor-short'];

/** 같은 구역의 다른 명소 사진을 하나 고른다(없으면 팀 보관 사진 목록). */
export function neighborPhoto(zone, id) {
  for (const item of loadList()) {
    if (item.id === id || item.zone !== zone) continue;
    const [photo] = usablePhotos(item.id);
    if (photo) return { path: photo.path, credit: photo.credit ?? photo.title ?? '', of: item.id };
  }
  const index = readJson(join(F, 'landmarks/photos-index.json')).photos ?? [];
  const other = index.find(p => existsSync(p.path) && !/peace|pyeonghwa/i.test(p.name));
  return other ? { path: other.path, credit: other.name, of: 'archive' } : null;
}

const PLAIN = '#d9d6cc';
export function plainWall(settings) {
  return {
    ...settings,
    facade: { ...(settings.facade ?? {}), finish: 'stucco', window: 'none', color: PLAIN, trim: PLAIN, frame: PLAIN, levels: [], base: { finish: 'stucco', heightM: 0.2, color: PLAIN } },
    trims: { sill: 0, hood: 0, guard: 0, rail: 0, unit: 0, pipe: 0, band: 0, fin: 0, cornice: false, balcony: false, columns: 0 },
    signs: [],
  };
}
export function oneFloorShort(settings, facts) {
  const floors = settings.facts?.floors ?? facts.floors?.use, height = settings.facts?.heightM ?? facts.height?.use;
  return { ...settings, facts: { ...(settings.facts ?? {}), floors: Math.max(1, floors - 1), heightM: Number((height * (floors - 1) / floors).toFixed(2)) } };
}

/** 한 명소의 가장 좋은 회차 그림으로 틀린 그림 세 건을 만들어 판정한다. 결과는 OUT/traps/<구역>.json과 judgements.jsonl. */
export async function runTraps({ config, zone, id, budget, state, noCapture = false }) {
  const best = state.best;
  if (!best) throw new Error('틀린 그림을 만들 회차가 없다(진짜 판정이 먼저 있어야 한다)');
  const entry = findLandmark(id), tiles = zoneTiles(zone), where = locateBuilding(entry, tiles);
  const photos = usablePhotos(id).map(p => ({ ...p, camera: best.cameras.find(c => c.photo === p.id) ?? best.cameras[0] }));
  const sheet = join(landmarkDir(id), `${best.stage}-${best.round}`, 'shots', `${id}-photo-0.jpg`);
  const real = await tilesOf(sheet);
  const results = [];
  const record = async (kind, compare, note) => {
    const judged = await judgeImages({ config, budget, entry, facts: where.facts, photos, compare, label: `${id} 틀린 그림 ${kind}`, limits: config.limits, context: { landmark: id, zone, trap: kind } });
    if (judged.stop) return { kind, stopped: judged.error.kind, note };
    const decided = decide(judged.output);
    writeJudgement(judgementRow({ landmark: id, zone, compare, settings: best.settingsHash, maker: null, judge: judged.id, output: judged.output, decided, extra: { trap: kind, expected: 'fail' } }));
    return { kind, verdict: decided.verdict, caught: decided.verdict === 'fail', reasons: decided.reasons.slice(0, 6), note, judge: judged.id };
  };
  const dir = join(landmarkDir(id), 'traps');
  // 1. 옆 건물 사진
  const other = neighborPhoto(zone, id);
  if (other) {
    const tag = `${entry.name} · 실물 ${other.credit}`;
    const near = await retag(other.path, tag);
    const compare = await writeCompare(join(dir, 'neighbor-photo'), { ...real, photoNear: near, photoMid: near, oursDayNear: real.oursDayNear, oursDuskNear: real.oursDuskNear, oursDayMid: real.oursDayMid, oursDuskMid: real.oursDuskMid });
    results.push(await record('neighbor-photo', compare, `사진은 ${other.of}의 것`));
  }
  // 2~3. 우리 화면을 일부러 틀리게 한 설정으로 다시 찍는다
  if (!noCapture && best.settings) {
    const contract = await loadContract(), autoPub = await writeAutoPub(zone, tiles);
    for (const kind of ['plain-wall', 'one-floor-short']) {
      const variant = kind === 'plain-wall' ? plainWall(best.settings) : oneFloorShort(best.settings, where.facts);
      const kindDir = join(dir, kind);
      mkdirSync(kindDir, { recursive: true });
      const merged = contract.mergeSettings(where.shape ?? {}, variant);
      const verdict = contract.checkSettings(merged);
      if (!verdict.ok) { results.push({ kind, error: `틀린 설정이 검사를 통과하지 못했다 ${verdict.errors[0]?.path}` }); continue; }
      await writeRoundPub({ zone, dir: join(kindDir, 'pub'), tile: where.tile, override: { [where.key]: contract.normalizeSettings(variant) }, autoPub });
      const list = writeCaptureInput({ dir: join(kindDir, 'input'), landmark: entry, height: variant.facts?.heightM ?? 20, front: photos[0].camera.bearing, reach: 10, photos: photos.map(p => ({ path: p.path, camera: p.camera, credit: p.credit, title: p.title })) });
      const shot = await capture({ listFile: list, settingsDir: join(kindDir, 'pub'), outDir: join(kindDir, 'shots'), id, timeoutMinutes: config.capture.closeupsTimeoutMinutes });
      const variantSheet = join(kindDir, 'shots', `${id}-photo-0.jpg`);
      if (!existsSync(variantSheet)) { results.push({ kind, error: `비교 시트가 없다(종료 ${shot.code})` }); continue; }
      const mine = await tilesOf(variantSheet);
      const compare = await writeCompare(join(kindDir, 'compare'), { ...real, oursDayNear: mine.oursDayNear, oursDuskNear: mine.oursDuskNear, oursDayMid: mine.oursDayMid, oursDuskMid: mine.oursDuskMid });
      results.push(await record(kind, compare, kind === 'plain-wall' ? '창·장식·간판을 모두 뺀 민무늬 미장 벽' : '층수를 하나 줄인 건물'));
    }
  }
  const judged = results.filter(r => r.verdict), passed = judged.filter(r => r.verdict === 'pass');
  const summary = { v: 1, zone, landmark: id, at: new Date().toISOString(), traps: results, count: judged.length, required: config.limits.trapsPerZone, passed: passed.length, valid: judged.length >= config.limits.trapsPerZone && passed.length === 0 };
  mkdirSync(join(OUT, 'traps'), { recursive: true });
  writeFileSync(join(OUT, 'traps', `${zone}.json`), JSON.stringify(summary, null, 1));
  return summary;
}
