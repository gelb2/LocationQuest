// 정본 [프레임 절대 방어선](../../design/RENDERING-STRATEGY-CANON.md#프레임-절대-방어선)
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import sharp from 'sharp';
import { compareImages, compareFrames } from './quality.mjs';
import { lights } from './poses.mjs';
import { validateOpening } from './transition.mjs';

export const matrix = ['webkit-phone', 'webkit-tablet', 'chrome-phone', 'chrome-desktop'];
const actions = ['menu', 'explore', 'swipe', 'return-menu', 'shop', 'route', 'opening', 'battle', 'pause', 'exit-menu'];
export const phases = [...actions, ...Object.keys(lights)];
export const required = [
  ...actions.filter(p => p !== 'opening').flatMap(p => [p + '-scene', p + '-labels']),
  'map-moved', 'zoom-unchanged', 'return-menu-held', 'opening-timing', 'opening-assets',
  'battle-route', 'battle-running', 'clock-paused',
];

export function validateCapture(run, key, commit) {
  if (!run) return ['missing-capture'];
  const issues = [];
  const [engine, profile] = key.split('-');
  if (run.commit !== commit || !/^[0-9a-f]{40}$/.test(commit)) issues.push('commit');
  if (run.engine !== engine || run.profile !== profile || !run.version) issues.push('browser');
  const size = run.screen;
  if (!(size?.width > 0 && size?.height > 0 && size?.ratio > 0)) issues.push('viewport');
  if (run.passed !== true || run.errors?.length !== 0 || run.game?.stoppedAt) issues.push('execution');
  if (run.network?.bad?.length !== 0 || !run.network.requests || !run.network.bytes) issues.push('assets');
  if (run.activity?.lost !== 0) issues.push('context');
  const checks = run.game?.assertions || [];
  for (const name of required) {
    if (checks.filter(r => r.name === name && r.ok === true).length !== 1) issues.push(name);
  }
  if (checks.some(r => !r.ok)) issues.push('assertion');
  if (run.game?.gesture?.input !== (profile === 'desktop' ? 'mouse' : engine === 'chrome' ? 'single-touch' : 'mouse-on-touch')) {
    issues.push('input');
  }
  const trace = run.game?.opening;
  if (!(trace?.assets && trace?.gaps && validateOpening(trace).loaded && validateOpening(trace).timing &&
    Number.isFinite(trace.readyToBattle) && trace.readyToBattle >= 0 && trace.gaps.reduce((s, n) => s + n, 0) >= 4900)) {
    issues.push('opening');
  }
  if (!isDeepStrictEqual(run.pictures, phases)) issues.push('pictures');
  for (const phase of phases) {
    const sample = run.frames?.[phase];
    if (!sample || sample.hidden || !sample.intact || !sample.raf?.length) issues.push(phase + '-frame');
    if (Object.hasOwn(lights, phase)) {
      const { pose, state } = run.fixed?.[phase] ?? {};
      const expected = { target: pose?.target, position: pose?.target?.map((v, i) => v + pose.offset[i]), zoom: 1 };
      if (pose?.day !== 225 || pose?.minute !== lights[phase] || !(state?.built > 0) || state.stable < 90 ||
        !state.tiles?.length || !sample?.rendered?.length || !aligned(sample, { from: expected, to: expected }) ||
        !isDeepStrictEqual(state.tiles, Object.keys(sample.to?.held ?? {}).sort())) issues.push(phase + '-pose');
    }
    if (phase === 'explore' || phase === 'battle') {
      if (sample?.raf?.length !== 180 || !(sample?.rendered?.length >= 60)) issues.push(phase + '-draw');
    }
  }
  return issues;
}

// 측정 구간 시작과 끝의 시점과 목표가 양쪽에서 1cm 안인지 확인한다. 타일 수나 화면 합성은 별도다.
export function aligned(a, b) {
  const close = (x, y) => x?.length === 3 && y?.length === 3 && Math.hypot(...x.map((v, i) => v - y[i])) <= .01;
  return ['from', 'to'].every(edge => {
    const x = a?.[edge], y = b?.[edge];
    return close(x?.target, y?.target) && close(x?.position, y?.position) && x.zoom === y.zoom && Number.isFinite(x.zoom);
  });
}

export function compareRuns(first, second, key, versions) {
  const reference = validateCapture(first, key, versions[0]);
  const candidate = validateCapture(second, key, versions[1]);
  const errors = [...reference.map(e => 'before-' + e), ...candidate.map(e => 'after-' + e)];
  const frames = {}, profile = key.split('-')[1];
  if (first?.version !== second?.version || !isDeepStrictEqual(first?.screen, second?.screen)) errors.push('settings');
  if (!isDeepStrictEqual(first?.game?.waypoints, second?.game?.waypoints) ||
      !isDeepStrictEqual(first?.game?.route?.stops, second?.game?.route?.stops)) errors.push('route-change');
  for (const phase of Object.keys(lights)) {
    if (!aligned(first?.frames?.[phase], second?.frames?.[phase]) ||
        !isDeepStrictEqual(first?.fixed?.[phase]?.state?.tiles, second?.fixed?.[phase]?.state?.tiles)) {
      errors.push(phase + '-settings');
    }
  }
  if (!isDeepStrictEqual(first?.game?.gesture, second?.game?.gesture)) errors.push('different-gesture');
  for (const stage of ['explore', 'battle', 'opening']) {
    const span = r => stage === 'opening' ? r?.game?.opening?.gaps : r?.frames?.[stage]?.rendered;
    const measure = compareFrames(span(first), span(second), { targetFps: profile === 'desktop' ? 60 : 40 });
    if (!measure.delta || measure.reasons.includes('insufficient-samples')) errors.push(stage + '-samples');
    measure.aligned = stage === 'opening' ? null : aligned(first?.frames?.[stage], second?.frames?.[stage]);
    if (measure.aligned === false) measure.reasons.push('different-camera');
    // 애니메이션은 매 장을 그려도 출발 또는 건너뛰기가 늦어질 수 있다. 실행 순서를 바꿔 검토할 차이만 표시한다.
    if (stage === 'opening') {
      const a = first?.game?.opening, b = second?.game?.opening;
      const delayed = key => Number.isFinite(a?.[key]) && Number.isFinite(b?.[key]) && b[key] - a[key] >= 1000;
      if (delayed('clickToStart')) measure.reasons.push('late-opening');
      if (delayed('startToReady')) measure.reasons.push('late-skip');
    }
    if ((measure.reasons.length || errors.length) && measure.decision === 'pass') measure.decision = 'review';
    frames[stage] = measure;
  }
  return { key, versions, errors, frames, images: {} };
}

async function pixels(path) {
  const { data, info: { width, height } } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width, height };
}
export async function loadCapture(folder) {
  return JSON.parse(await readFile(join(folder, 'capture.json'), 'utf8'));
}
export async function comparePair(before, after, key, versions) {
  const runs = await Promise.all([before, after].map(dir => loadCapture(dir).catch(() => null)));
  const result = compareRuns(...runs, key, versions);
  for (const phase of phases) {
    try {
      const [a, b] = await Promise.all([before, after].map(path => pixels(join(path, phase + '.png'))));
      const image = compareImages(a, b);
      if (image.changedRatio == null) result.errors.push(phase + '-size');
      image.aligned = aligned(runs[0]?.frames?.[phase], runs[1]?.frames?.[phase]);
      result.images[phase] = image;
    } catch {
      result.errors.push(phase + '-image');
    }
  }
  result.repeat = [];
  for (const directory of [before, after]) {
    try {
      const [day, again] = await Promise.all(['noon', 'repeat'].map(phase => pixels(join(directory, phase + '.png'))));
      result.repeat.push(compareImages(day, again));
    } catch { result.repeat.push(null); }
  }
  const states = [...Object.values(result.images), ...Object.values(result.frames)].map(item => item.decision);
  result.decision = result.errors.length || states.includes('fail') ? 'fail' : states.includes('review') ? 'review' : 'pass';
  result.runs = runs.map(run => {
    if (!run) return null;
    const op = run.game?.opening || {};
    const { commit, version, started, opened, finished, screen, errors, passed, network } = run;
    return { commit, version, started, opened, finished, screen, errors, passed, network,
      assertions: run.game?.assertions?.map(({ name, ok }) => ({ name, ok })), gesture: run.game?.gesture,
      opening: { start: op.clickToStart, frame: op.startToFrame, ready: op.startToReady, handover: op.readyToBattle,
        lead: op.assets?.length ? op.click - Math.max(...op.assets.map(a => a.responseEnd)) : null } };
  });
  return result;
}
