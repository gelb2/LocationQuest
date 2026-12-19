// 광주 기준판을 만든다: 숫자(baseline.json)와 그림(evidence/gwangju-baseline/*.webp).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { city } from './data.mjs';
import { here, root, start } from './lib.mjs';
import { busiestCrossing, meanProfile } from './crossings.mjs';
import { buildingItems, layerMeans, partRatios } from './tiles.mjs';
import { loadThresholds } from './thresholds.mjs';
import { clocks, DATE, shootTarget, targetAt } from './shoot.mjs';
import { zoneTiles } from './tiles.mjs';
import { kinds, middleOf, pickKinds } from './kinds.mjs';
import { regionOf } from './data.mjs';
import { frontViews, targetOfBuilding } from './shoot.mjs';

export const BASE_TILES = ['13_16', '13_17', '10_19'];
export const baselineFile = join(here, 'baseline.json');
export const pictureDir = join(root, 'evidence/gwangju-baseline');

export async function buildBaseline({ pictures = true } = {}) {
  const c = city('gwangju'), all = Object.keys(c.index.tiles);
  const { means, tiles: counted, big } = layerMeans(c, all);
  const baseline = { v: 1, city: 'gwangju', tiles: BASE_TILES, revision: c.index.revision, inputs: { tileIndex: c.index.revision }, cityMeans: means, bigTiles: big,
    buildings: buildingItems(c, all), parts: partRatios(c, BASE_TILES), pictures: [] };
  const spots = BASE_TILES.map(id => { const p = busiestCrossing(c, id), target = targetAt(c, id, p.at); return { tile: id, profile: p, target }; });
  baseline.profile = meanProfile(spots.map(s => s.profile));
  baseline.spots = spots.map(s => ({ tile: s.tile, crossing: s.profile.at, profile: Object.fromEntries(['buildings', 'width', 'shop', 'home', 'tall'].map(k => [k, +s.profile[k].toFixed(3)])), target: s.target }));
  // 종류마다 세 채(주택, 공동주택, 상가, 업무, 공공은 경안천 구역 둘레, 한옥은 남한산성 둘레). 높이가 가운데인 한 채가 기준이다.
  const picks = { ...pickKinds(c, zoneTiles(c, 'gyeongan'), regionOf(c, 'gyeongan')), hanok: pickKinds(c, zoneTiles(c, 'namhansanseong'), regionOf(c, 'namhansanseong')).hanok };
  baseline.kinds = Object.fromEntries(Object.entries(picks).map(([k, list]) => {
    if (!list.length) return [k, null];
    const samples = list.map((e, i) => { const target = targetOfBuilding(c, e.tile, e.data, e.item, e.name); target.views = frontViews(target); return { id: `kind-${k}-${i + 1}`, tile: e.tile, target }; });
    return [k, { label: kinds[k], reference: samples[middleOf(list)].id, samples }];
  }));
  baseline.thresholds = loadThresholds().hash;
  baseline.clocks = Object.fromEntries(Object.entries(clocks).map(([k, v]) => [k, v.text]));
  if (pictures) {
    const app = await start({});
    try {
      mkdirSync(pictureDir, { recursive: true });
      for (const [k, e] of Object.entries(baseline.kinds)) {
        if (!e) continue;
        for (const sample of e.samples) {
          const { pictures: shots, errors } = await shootTarget(app, c, sample.target, sample.id, pictureDir, { only: ['day', 'night'] });
          if (errors.length) console.error(sample.id, '오류', errors.slice(0, 3));
          for (const p of shots) baseline.pictures.push({ id: p.id, kind: k, sample: sample.id, reference: sample.id === e.reference, file: p.file ? 'evidence/gwangju-baseline/' + p.id + '.webp' : null, camera: p.camera ?? null, clock: p.clock ?? null, date: DATE, distance: p.distance, time: p.time, ...(p.awayM && { awayM: p.awayM }), ...(p.failed && { failed: p.failed }) });
          console.log('종류', k, e.label, sample.id, sample.target.name ?? sample.target.building, sample.id === e.reference ? '(기준)' : '', shots.length, '장');
        }
      }
      for (const s of spots) {
        const { pictures: shots, errors } = await shootTarget(app, c, s.target, s.tile, pictureDir);
        if (errors.length) console.error(s.tile, '오류', errors.slice(0, 3));
        for (const p of shots) baseline.pictures.push({ id: p.id, file: p.file ? 'evidence/gwangju-baseline/' + p.id + '.webp' : null, camera: p.camera ?? null, clock: p.clock ?? null, date: DATE, distance: p.distance, time: p.time, ...(p.failed && { failed: p.failed }) });
        console.log(s.tile, shots.length, '장');
      }
    } finally { await app.close(); }
  }
  writeFileSync(baselineFile, JSON.stringify(baseline, null, 1) + '\n');
  baseline.hash = createHash('sha256').update(JSON.stringify(baseline)).digest('hex').slice(0, 12);
  return baseline;
}

/** baseline.json에서 설 자리를 못 찾아 빈 그림만 다시 찍는다. */
export async function fillBaseline() {
  const c = city('gwangju'), baseline = JSON.parse(readFileSync(baselineFile, 'utf8')), app = await start({});
  try {
    const jobs = [...baseline.spots.map(s => ({ id: s.tile, target: s.target, only: undefined })), ...Object.values(baseline.kinds).filter(Boolean).flatMap(e => e.samples.map(sm => ({ id: sm.id, target: sm.target, only: ['day', 'night'] })))];
    for (const job of jobs) {
      const failed = baseline.pictures.filter(p => p.failed && p.id.startsWith(job.id + '-'));
      if (!failed.length) continue;
      const names = [...new Set(failed.map(p => p.distance))];
      const { pictures } = await shootTarget(app, c, job.target, job.id, pictureDir, { only: job.only, distanceNames: names });
      for (const p of pictures) {
        const at = baseline.pictures.findIndex(q => q.id === p.id);
        if (at >= 0) baseline.pictures[at] = { id: p.id, ...(job.id.startsWith('kind-') && { kind: job.id.split('-')[1], sample: job.id.replace(/-(wall|near|street|above)-.*/, '') }), file: p.file ? 'evidence/gwangju-baseline/' + p.id + '.webp' : null, camera: p.camera ?? null, clock: p.clock ?? null, date: DATE, distance: p.distance, time: p.time, ...(p.failed && { failed: p.failed }) };
      }
      console.log(job.id, '다시', failed.length, '장 중', pictures.filter(p => p.file).length, '장 찍음');
    }
  } finally { await app.close(); }
  writeFileSync(baselineFile, JSON.stringify(baseline, null, 1) + '\n');
  return baseline;
}

/** 숫자만 다시 센다. 그림·촬영 자리·종류 대표는 baseline.json에 있는 그대로 둔다. */
export function renumber() {
  const c = city('gwangju'), baseline = JSON.parse(readFileSync(baselineFile, 'utf8')), { means, big } = layerMeans(c, Object.keys(c.index.tiles));
  Object.assign(baseline, { cityMeans: means, bigTiles: big, buildings: buildingItems(c, Object.keys(c.index.tiles)), parts: partRatios(c, baseline.tiles), thresholds: loadThresholds().hash });
  writeFileSync(baselineFile, JSON.stringify(baseline, null, 1) + '\n');
  return baseline;
}

/** 종류별 기준만 다시 만든다(세 채씩, 건물 정면 기준 거리). 건널목 그림과 숫자는 그대로 둔다. */
export async function rebuildKinds(only) {
  const c = city('gwangju'), baseline = JSON.parse(readFileSync(baselineFile, 'utf8')), old = baseline.kinds;
  const picks = { ...pickKinds(c, zoneTiles(c, 'gyeongan'), regionOf(c, 'gyeongan')), hanok: pickKinds(c, zoneTiles(c, 'namhansanseong'), regionOf(c, 'namhansanseong')).hanok };
  baseline.kinds = Object.fromEntries(Object.entries(picks).map(([k, list]) => {
    if (only && !only.includes(k)) return [k, old[k]];
    if (!list.length) return [k, null];
    const samples = list.map((e, i) => { const target = targetOfBuilding(c, e.tile, e.data, e.item, e.name); target.views = frontViews(target); return { id: `kind-${k}-${i + 1}`, tile: e.tile, target }; });
    return [k, { label: kinds[k], reference: samples[middleOf(list)].id, samples }];
  }));
  const mine = p => !only || only.includes(p.kind);
  baseline.pictures = baseline.pictures.filter(p => !(p.kind && mine(p)));
  for (const f of (await import('node:fs')).readdirSync(pictureDir)) if (f.startsWith('kind-') && (!only || only.some(k => f.startsWith('kind-' + k + '-')))) (await import('node:fs')).rmSync(join(pictureDir, f));
  const app = await start({});
  try {
    for (const [k, e] of Object.entries(baseline.kinds)) {
      if (!e || (only && !only.includes(k))) continue;
      for (const sample of e.samples) {
        const { pictures: shots, errors } = await shootTarget(app, c, sample.target, sample.id, pictureDir, { only: ['day', 'night'] });
        if (errors.length) console.error(sample.id, '오류', errors.slice(0, 3));
        for (const p of shots) baseline.pictures.push({ id: p.id, kind: k, sample: sample.id, reference: sample.id === e.reference, file: p.file ? 'evidence/gwangju-baseline/' + p.id + '.webp' : null, camera: p.camera ?? null, clock: p.clock ?? null, date: DATE, distance: p.distance, time: p.time, ...(p.awayM && { awayM: p.awayM }), ...(p.failed && { failed: p.failed }) });
        console.log('종류', k, sample.id, sample.target.name ?? sample.target.building, sample.id === e.reference ? '(기준)' : '', shots.length, '장');
      }
    }
  } finally { await app.close(); }
  writeFileSync(baselineFile, JSON.stringify(baseline, null, 1) + '\n');
  return baseline;
}

/** 종류별 기준의 한 거리만 다시 찍는다(건물 정면 기준 값은 frontViews에서 다시 구한다). */
export async function reshootKinds(names) {
  const c = city('gwangju'), baseline = JSON.parse(readFileSync(baselineFile, 'utf8')), app = await start({});
  try {
    for (const e of Object.values(baseline.kinds).filter(Boolean)) for (const sample of e.samples) {
      sample.target.views = frontViews(sample.target);
      const { pictures: shots } = await shootTarget(app, c, sample.target, sample.id, pictureDir, { only: ['day', 'night'], distanceNames: names });
      for (const p of shots) {
        const row = { id: p.id, kind: e.label && sample.id.split('-')[1], sample: sample.id, reference: sample.id === e.reference, file: p.file ? 'evidence/gwangju-baseline/' + p.id + '.webp' : null, camera: p.camera ?? null, clock: p.clock ?? null, date: DATE, distance: p.distance, time: p.time, ...(p.awayM && { awayM: p.awayM }), ...(p.failed && { failed: p.failed }) };
        const at = baseline.pictures.findIndex(q => q.id === p.id);
        if (at >= 0) baseline.pictures[at] = row; else baseline.pictures.push(row);
      }
      console.log(sample.id, names.join(','), shots.length, '장', 'near', sample.target.views.near[0]);
    }
  } finally { await app.close(); }
  writeFileSync(baselineFile, JSON.stringify(baseline, null, 1) + '\n');
}
