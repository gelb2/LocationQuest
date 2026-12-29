import assert from 'node:assert/strict';
import test from 'node:test';
import { aligned, compareRuns, matrix, phases, required, validateCapture } from './compare.mjs';
import { lights } from './poses.mjs';
import { outcome } from './run.mjs';
import { summary } from './suite.mjs';
import { validateOpening } from './transition.mjs';

function example() {
  const view = { target: [1, 2, 3], position: [4, 5, 6], zoom: 1, held: { center: {} } };
  const run = {
    commit: 'a'.repeat(40), engine: 'chrome', version: '159', profile: 'phone', screen: { width: 844, height: 390, ratio: 3 },
    errors: [], network: { bad: [], requests: 30, bytes: 4000 }, activity: { lost: 0 }, passed: true,
    game: {
      assertions: required.map(name => ({ name, ok: true })), gesture: { input: 'single-touch', onPin: true },
      opening: {
        click: 30, begin: 130, clickToStart: 100, startToFrame: 12, startToReady: 120, readyToBattle: 6000,
        gaps: Array(300).fill(16.7),
        assets: Array.from({ length: 15 }, (_, i) => ({ file: i + (i < 10 ? '.jpg' : '.mp3'), startTime: i, responseEnd: i + 1 })),
      },
      waypoints: ['city'], route: { stops: ['start', 'city'] },
    },
    pictures: [...phases], frames: {}, fixed: {},
  };
  for (const stage of phases) run.frames[stage] = { from: structuredClone(view), to: structuredClone(view),
    raf: Array(180).fill(16), rendered: Array(180).fill(16), hidden: false, intact: true };
  for (const [name, minute] of Object.entries(lights)) run.fixed[name] = {
    pose: { day: 225, minute, target: [1, 2, 3], offset: [3, 3, 3] },
    state: { tiles: ['center'], built: 1, stable: 90 },
  };
  return run;
}

test('한 장면이나 한 동작이라도 없으면 실행기의 성공 표시만으로 통과하지 않는다', () => {
  const run = example(), issues = () => validateCapture(run, 'chrome-phone', run.commit);
  assert.deepEqual(issues(), []);
  run.pictures.pop();
  run.game.assertions.shift();
  run.game.gesture.input = 'mouse-on-touch';
  run.frames.battle.rendered = [];
  run.activity.lost++;
  assert.deepEqual(issues().sort(), ['battle-draw', 'context', 'input', 'menu-scene', 'pictures']);
});

test('프레임이 같아도 출발이나 오프닝 건너뛰기가 1초 이상 늦어지면 따로 표시한다', () => {
  const a = example(), b = example();
  const check = () => compareRuns(a, b, 'chrome-phone', [a.commit, b.commit]).frames.opening;
  const normal = check().reasons;
  b.game.opening.startToReady += 999;
  assert.deepEqual(check().reasons, normal);
  b.game.opening.startToReady += 1;
  assert.deepEqual(check().reasons, [...normal, 'late-skip']);
  assert.equal(check().decision, 'review');
  b.game.opening.startToReady = 120;
  b.game.opening.clickToStart += 1000;
  assert.deepEqual(check().reasons, [...normal, 'late-opening']);
});

test('판본, 브라우저, 경로가 다르거나 카메라가 1cm 넘게 움직이면 똑같은 판정으로 넘기지 않는다', () => {
  const a = example(), b = example();
  const check = () => compareRuns(a, b, 'chrome-phone', [a.commit, a.commit]);
  assert.deepEqual(check().errors, []);
  b.frames.noon.to.position[0] += .009;
  assert.ok(aligned(a.frames.noon, b.frames.noon));
  b.frames.noon.to.position[0] += .002;
  b.version = '160';
  b.commit = 'b'.repeat(40);
  b.game.route.stops.reverse();
  const { errors, frames } = check();
  for (const name of ['settings', 'after-commit', 'route-change', 'after-noon-pose', 'noon-settings']) assert.ok(errors.includes(name), name);
  assert.equal(frames.battle.decision, 'review');
  b.fixed.night.state.tiles = ['another'];
  assert.ok(check().errors.includes('night-settings'));
});

test('오프닝 자산의 누락, 중복으로 가린 누락, 클릭 후 재요청과 늦은 응답을 가린다', () => {
  const trace = example().game.opening;
  const valid = () => validateOpening(trace).loaded;
  assert.ok(valid());
  trace.assets[0].responseEnd = 31;
  assert.equal(valid(), false);
  trace.assets[0].responseEnd = 20;
  trace.assets.push({ file: '0.jpg', startTime: 31, responseEnd: 32 });
  assert.equal(valid(), false);
  trace.assets.pop();
  trace.assets[9].file = trace.assets[1].file;
  assert.equal(valid(), false);
});

test('조작 중인 그림 호출과 오프닝 화면 갱신을 분리한다', () => {
  const a = example(), b = example();
  b.frames.battle.rendered = Array(120).fill(33.4);
  const { frames } = compareRuns(a, b, 'chrome-phone', [a.commit, b.commit]);
  assert.equal(frames.battle.decision, 'fail');
  assert.equal(frames.opening.decision, 'pass');
  assert.equal(frames.explore.decision, 'pass');
});

test('실패, 미실행, 일부 결과만 있는 경우와 검토 대기를 구별한다', () => {
  const text = 'ℹ tests 2\nℹ pass 2\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 120.1\n';
  const ok = summary(text, 0);
  assert.equal(ok.passed, true);
  for (const bad of ['', text.replace('skipped 0', 'skipped 1'), text.replace('pass 2', 'pass 1'), '✖ error\n' + text]) {
    assert.equal(summary(bad, 0).passed, false);
  }
  assert.equal(summary(text, 'SIGTERM').passed, false);
  const value = { checks: { map: ok, tools: ok }, errors: [], pairs: matrix.map(key => ({ key, decision: 'pass' })),
    drawing: { passed: true, parts: ['phone', 'desktop'].flatMap(device =>
      ['walk', 'stream', 'lap', 'sights'].map(part => ({ device, part,
        input: ['stream', 'sights'].includes(part) ? ['벽'] : [], view: { found: [], seen: ['벽'] } }))) } };
  assert.equal(outcome(value), 'pass');
  const repeated = structuredClone(value);
  repeated.drawing.parts[1] = repeated.drawing.parts[0];
  assert.equal(outcome(repeated), 'fail');
  const broken = structuredClone(value);
  broken.drawing.parts[1].input = [];
  assert.equal(outcome(broken), 'fail');
  value.pairs[0].decision = 'review';
  assert.equal(outcome(value), 'review');
  value.drawing.parts[1].view.found.push({ slot: '예산' });
  assert.equal(outcome(value), 'fail');
  value.drawing.parts.splice(1, 1);
  assert.equal(outcome(value), 'fail');
});
