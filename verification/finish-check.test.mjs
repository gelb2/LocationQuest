import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  buildSteps,
  formatDuration,
  formatRoundMetrics,
  formatSummaryTable,
  main,
  parseArgs,
  readRoundSummary,
  runFinishChecks,
} from './check-finish.mjs';

function makeTempDir() {
  return mkdtempSync(join(tmpdir(), 'lq-finish-check-'));
}

test('parseArgs: 기본값과 유효한 플래그를 해석한다', () => {
  const defaults = parseArgs([]);
  assert.equal(defaults.error, undefined);
  assert.deepEqual(defaults.options, {
    skipFast: false,
    skipDraw: false,
    skipLeaks: false,
    failFast: false,
    dryRun: false,
    json: false,
    sim: null,
    build: null,
  });

  const full = parseArgs([
    '--skip-fast',
    '--skip-draw',
    '--skip-leaks',
    '--fail-fast',
    '--dry-run',
    '--json',
    '--sim=sim:iPhone Air',
    '--build', 'v12',
  ]);
  assert.equal(full.error, undefined);
  assert.equal(full.options.skipFast, true);
  assert.equal(full.options.skipDraw, true);
  assert.equal(full.options.skipLeaks, true);
  assert.equal(full.options.failFast, true);
  assert.equal(full.options.dryRun, true);
  assert.equal(full.options.json, true);
  assert.equal(full.options.sim, 'sim:iPhone Air');
  assert.equal(full.options.build, 'v12');
});

test('parseArgs: 잘못된 인자는 오류를 돌려주고 main은 종료 코드 2를 반환한다', async () => {
  for (const argv of [
    ['--unknown'],
    ['--sim=sim:iPhone Air'],
    ['--build=v12'],
    ['--sim='],
    ['--build'],
    ['positional'],
  ]) {
    const parsed = parseArgs(argv);
    assert.ok(parsed.error, `오류가 나야 함: ${argv.join(' ')}`);

    const errors = [];
    const code = await main(argv, { log: () => {}, error: text => errors.push(text) });
    assert.equal(code, 2);
    assert.ok(errors.length > 0);
  }
});

test('buildSteps: 시뮬레이터 대상이 없으면 sim-round를 건너뛴다', () => {
  const steps = buildSteps(parseArgs([]).options);
  assert.deepEqual(steps.map(s => s.id), ['fast-commit', 'draw-scene', 'leaks', 'sim-round']);
  assert.equal(steps[3].skip, true);
  assert.equal(steps[3].skipReason, '시뮬레이터 대상 미지정');

  const withSim = buildSteps(parseArgs(['--sim=sim:iPhone Air', '--build=r7']).options);
  assert.equal(withSim[3].skip, false);
  assert.deepEqual(withSim[3].args, ['ios/scripts/round.mjs', 'sim:iPhone Air', '--build=r7']);
});

test('dry-run: 명령을 실행하지 않고 계획 표와 종료 코드 0을 반환한다', async () => {
  let called = 0;
  const output = [];
  const code = await main(['--dry-run'], {
    runner: async () => { called += 1; return { exitCode: 0, stdout: '', stderr: '' }; },
    log: text => output.push(text),
    error: () => {},
  });

  assert.equal(code, 0);
  assert.equal(called, 0);
  const table = output.join('\n');
  assert.match(table, /\| fast-commit \| DRY-RUN \|/);
  assert.match(table, /\| draw-scene \| DRY-RUN \|/);
  assert.match(table, /\| leaks \| DRY-RUN \|/);
  assert.match(table, /\| sim-round \| SKIP \(시뮬레이터 대상 미지정\) \|/);
  assert.match(table, /DRY-RUN \(실행 예정 3, 건너뜀 1\)/);
});

test('runFinishChecks: 모두 통과하면 exitCode 0과 핵심 수치를 모은다', async () => {
  const ran = [];
  let tick = 0;
  const result = await runFinishChecks(
    parseArgs([]).options,
    {
      now: () => (tick += 250),
      runner: async (command, args, step) => {
        ran.push([command, ...args].join(' '));
        if (step.id === 'fast-commit') return { exitCode: 0, stdout: 'fast ok\n', stderr: '' };
        if (step.id === 'draw-scene') return { exitCode: 0, stdout: '네 화면에 그려지는 것이 모두 조건표대로입니다.\n', stderr: '' };
        if (step.id === 'leaks') return { exitCode: 0, stdout: '통과: 회차마다 느는 것이 없습니다.\n', stderr: '' };
        return { exitCode: 0, stdout: '', stderr: '' };
      },
    },
  );

  assert.equal(result.pass, true);
  assert.equal(result.exitCode, 0);
  assert.deepEqual(ran, [
    'node verification/check-fast-commit.mjs',
    'npm run check:draw-scene',
    'npm run check:leaks',
  ]);
  assert.equal(result.steps[1].metrics, '어긋난 줄 0개');
  assert.equal(result.steps[2].metrics, '누수 없음');
  assert.equal(result.steps[3].status, 'SKIP');
  assert.equal(result.steps[3].skipReason, '시뮬레이터 대상 미지정');

  const table = formatSummaryTable(result.steps);
  assert.match(table, /PASS \(통과 3, 건너뜀 1\)/);
});

test('runFinishChecks: skip 플래그와 fail-summary / fail-fast를 처리한다', async () => {
  const skipResult = await runFinishChecks(
    parseArgs(['--skip-fast', '--skip-leaks']).options,
    {
      runner: async () => ({ exitCode: 0, stdout: '조건표와 어긋난 줄 0개\n', stderr: '' }),
    },
  );
  assert.equal(skipResult.exitCode, 0);
  assert.equal(skipResult.steps[0].status, 'SKIP');
  assert.equal(skipResult.steps[0].skipReason, '--skip-fast 지정');
  assert.equal(skipResult.steps[1].status, 'PASS');
  assert.equal(skipResult.steps[2].status, 'SKIP');
  assert.equal(skipResult.steps[2].skipReason, '--skip-leaks 지정');

  const summaryRan = [];
  const failSummary = await runFinishChecks(
    parseArgs([]).options,
    {
      runner: async (_cmd, _args, step) => {
        summaryRan.push(step.id);
        return step.id === 'draw-scene'
          ? { exitCode: 1, stdout: '조건표와 어긋난 줄 2개\n', stderr: '' }
          : { exitCode: 0, stdout: '통과: 회차마다 느는 것이 없습니다.\n', stderr: '' };
      },
    },
  );
  assert.equal(failSummary.pass, false);
  assert.equal(failSummary.exitCode, 1);
  assert.deepEqual(summaryRan, ['fast-commit', 'draw-scene', 'leaks']);
  assert.equal(failSummary.steps[1].status, 'FAIL');
  assert.equal(failSummary.steps[1].metrics, '어긋난 줄 2개');
  assert.equal(failSummary.steps[2].status, 'PASS');
  assert.match(formatSummaryTable(failSummary.steps), /FAIL \(통과 2, 실패 1, 건너뜀 1\)/);

  const fastRan = [];
  const failFast = await runFinishChecks(
    parseArgs(['--fail-fast']).options,
    {
      runner: async (_cmd, _args, step) => {
        fastRan.push(step.id);
        return step.id === 'draw-scene'
          ? { exitCode: 1, stdout: '조건표와 어긋난 줄 1개\n', stderr: '' }
          : { exitCode: 0, stdout: 'ok\n', stderr: '' };
      },
    },
  );
  assert.equal(failFast.exitCode, 1);
  assert.deepEqual(fastRan, ['fast-commit', 'draw-scene']);
  assert.equal(failFast.steps[2].status, 'SKIP');
  assert.equal(failFast.steps[2].skipReason, '앞 단계 실패(--fail-fast)');
});

test('main: --json 출력 형식이 맞고 sim-round 출력의 회차 폴더를 요약한다', async () => {
  const dir = makeTempDir();
  try {
    writeFileSync(join(dir, 'run.json'), JSON.stringify({
      device: 'iphone',
      build: 'b42',
      webMb: 210,
      gpuMb: 90,
      appMb: 35,
      footprint: 335,
    }));
    writeFileSync(join(dir, 'floor-iphone.json'), JSON.stringify({
      check: 'floor/iphone',
      verdict: 'pass',
      pass: true,
      runs: [46.0, 48.0, 50.0],
      scaled: {
        rounds: [[
          { name: '북쪽', main: 6.0, webgl: 2.0, gpu: 4.0, calls: 110, triangles: 42000 },
          { name: '남쪽', main: 8.0, webgl: 3.0, gpu: 5.0, calls: 140, triangles: 51000 },
        ]],
      },
    }));

    const out = [];
    const code = await main(
      ['--skip-fast', '--skip-draw', '--skip-leaks', '--sim=sim:iPhone Air', '--build=b42', '--json'],
      {
        runner: async () => ({ exitCode: 0, stdout: `로그\n${dir}\n`, stderr: '' }),
        log: text => out.push(text),
        error: () => {},
      },
    );
    assert.equal(code, 0);
    const json = JSON.parse(out.join('\n'));
    assert.equal(json.mode, 'run');
    assert.equal(json.pass, true);
    assert.equal(json.exitCode, 0);
    const simStep = json.steps.find(step => step.id === 'sim-round');
    assert.equal(simStep.status, 'PASS');
    assert.equal(simStep.roundSummary.fps, 48);
    assert.equal(simStep.roundSummary.webMb, 210);
    assert.equal(simStep.roundSummary.gpuMb, 90);
    assert.equal(simStep.roundSummary.appMb, 35);
    assert.equal(simStep.roundSummary.footprint, 335);
    assert.match(simStep.metrics, /FPS 48\.0/);
    assert.match(simStep.metrics, /mem fp 335MB\/web 210MB\/gpu 90MB\/app 35MB/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('readRoundSummary: 물리 메모리 필드가 없을 때와 있을 때를 모두 읽는다', () => {
  assert.equal(readRoundSummary(join(tmpdir(), 'lq-does-not-exist-xyz')), null);

  const emptyDir = makeTempDir();
  const baseDir = makeTempDir();
  const marksDir = makeTempDir();
  const sheetOnlyDir = makeTempDir();

  try {
    assert.equal(readRoundSummary(emptyDir), null);

    // 1. 기존 필드만 있는 회차 (메모리 미측정)
    writeFileSync(join(baseDir, 'run.json'), JSON.stringify({
      device: 'desktop',
      build: 'r1',
      memory: '안 잼: 시스템 제한',
    }));
    writeFileSync(join(baseDir, 'floor-desktop.json'), JSON.stringify({
      check: 'floor/desktop',
      verdict: 'pass',
      pass: true,
      runs: [60.0, 62.0, 59.0],
      direct: {
        rounds: [[
          { name: '광화문', script: 5, main: 4.0, webgl: 2.0, gpu: 6.0, mean: 16.0, calls: 200, triangles: 80000 },
          { name: '시청', script: 7, main: 6.0, webgl: 3.0, gpu: 8.0, mean: 16.5, calls: 250, triangles: 95000 },
        ]],
      },
    }));
    writeFileSync(join(baseDir, 'sheet.md'), '맥(맥에서 바로 잼): 합격, 가장 느린 구간 초당 60.0장\n');

    const base = readRoundSummary(baseDir);
    assert.equal(base.device, 'desktop');
    assert.equal(base.build, 'r1');
    assert.equal(base.verdict, 'pass');
    assert.equal(base.fps, 60);
    assert.equal(base.cpuMs, 5);
    assert.equal(base.webglMs, 2.5);
    assert.equal(base.gpuMs, 7);
    assert.equal(base.calls, 250);
    assert.equal(base.triangles, 95000);
    assert.equal(base.webMb, null);
    assert.equal(base.gpuMb, null);
    assert.equal(base.appMb, null);
    assert.equal(base.footprint, null);
    assert.equal(base.memoryNote, '안 잼: 시스템 제한');
    assert.equal(
      formatRoundMetrics(base),
      'FPS 60.0 · CPU 5.0ms · GPU 7.0ms · draw 250 · tri 95,000',
    );

    // 2. watchMemory의 marks 형태를 포함한 물리 메모리 회차
    writeFileSync(join(marksDir, 'floor-iphone.json'), JSON.stringify({
      verdict: 'fail',
      pass: false,
      runs: [38.5],
      memory: {
        footprintMb: 412,
        marks: [
          { mark: '열림', now: { web: 120, gpu: 60, app: 28 }, peak: { web: 180, gpu: 75, app: 30 } },
          { mark: '전투', now: { web: 220, gpu: 100, app: 34 }, peak: { web: 260, gpu: 115, app: 36 } },
        ],
      },
    }));

    const withMarks = readRoundSummary(marksDir);
    assert.equal(withMarks.verdict, 'fail');
    assert.equal(withMarks.fps, 38.5);
    assert.equal(withMarks.footprint, 412);
    assert.equal(withMarks.webMb, 260);
    assert.equal(withMarks.gpuMb, 115);
    assert.equal(withMarks.appMb, 36);
    assert.deepEqual(withMarks.memory, {
      webMb: 260,
      gpuMb: 115,
      appMb: 36,
      footprint: 412,
    });
    assert.match(formatRoundMetrics(withMarks), /mem fp 412MB\/web 260MB\/gpu 115MB\/app 36MB/);

    // 3. sheet.md만 있는 경우
    writeFileSync(join(sheetOnlyDir, 'sheet.md'), '아이폰(시뮬레이터 환산): 합격, 가장 느린 구간 초당 44.5장\n');
    const sheetOnly = readRoundSummary(sheetOnlyDir);
    assert.equal(sheetOnly.verdict, 'pass');
    assert.equal(sheetOnly.fps, 44.5);
    assert.deepEqual(sheetOnly.sources, ['sheet.md']);
  } finally {
    for (const dir of [emptyDir, baseDir, marksDir, sheetOnlyDir]) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('formatDuration과 formatSummaryTable은 경계값을 읽기 쉽게 출력한다', () => {
  assert.equal(formatDuration(null), '-');
  assert.equal(formatDuration(42), '42ms');
  assert.equal(formatDuration(1540), '1.5s');

  const table = formatSummaryTable([
    { label: 'fast-commit', status: 'PASS', durationMs: 320, metrics: 'ok' },
    { label: 'sim-round', status: 'SKIP', skipReason: '시뮬레이터 대상 미지정', durationMs: null, metrics: '-' },
  ]);
  assert.equal(
    table,
    [
      '| 항목 | 상태 | 소요 시간 | 핵심 수치 |',
      '| --- | --- | --- | --- |',
      '| fast-commit | PASS | 320ms | ok |',
      '| sim-round | SKIP (시뮬레이터 대상 미지정) | - | - |',
      '',
      'PASS (통과 1, 건너뜀 1)',
    ].join('\n'),
  );
});

test('readRoundSummary: M8 round.mjs 물리 메모리(runPeak/steady/growth/verdict) 형식을 읽는다', () => {
  const dir = makeTempDir();
  try {
    writeFileSync(join(dir, 'floor-iphone.json'), JSON.stringify({
      check: 'floor/iphone',
      verdict: 'fail',
      pass: false,
      runs: [12.6, 13.3, 12.2, 12.8],
      memory: {
        unit: 'MiB',
        runPeak: { app: 34, web: 967, gpu: 500, total: 1492 },
        steady: { app: 33.1, web: 950.2, gpu: 490.9, total: 1474.2 },
        growth: { app: 0.1, web: 25.7, gpu: 7.1, total: 32.9 },
        verdict: false,
      },
    }));

    const summary = readRoundSummary(dir);
    assert.equal(summary.fps, 12.7);
    assert.equal(summary.footprint, 1492);
    assert.equal(summary.webMb, 967);
    assert.equal(summary.gpuMb, 500);
    assert.equal(summary.appMb, 34);
    assert.deepEqual(summary.memory, {
      webMb: 967,
      gpuMb: 500,
      appMb: 34,
      footprint: 1492,
      steadyTotalMb: 1474.2,
      growthMb: 32.9,
      verdict: false,
    });
    assert.match(formatRoundMetrics(summary), /mem fp 1492MB\/web 967MB\/gpu 500MB\/app 34MB/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
