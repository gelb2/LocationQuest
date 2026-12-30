// 정본: [성능 예산과 시뮬레이터 회차](../design/RENDERING-STRATEGY-CANON.md#성능-예산과-시뮬레이터-회차)
// 병합·출시 전 사용자가 직접 실행하는 통합 측정 CLI. 빠른 커밋 검사, 장면 검사, 메모리 누수 검사, 선택적 시뮬레이터 회차를 차례로 돌리고 요약 표를 출력한다.
// 쓰는 법: node verification/check-finish.mjs [--skip-fast] [--skip-draw] [--skip-leaks] [--sim=<대상> --build=<판>] [--fail-fast] [--dry-run] [--json]
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = '쓰는 법: node verification/check-finish.mjs [--skip-fast] [--skip-draw] [--skip-leaks] [--sim=<대상> --build=<판>] [--fail-fast] [--dry-run] [--json]';

const BOOLEAN_FLAGS = new Map([
  ['--skip-fast', 'skipFast'],
  ['--skip-draw', 'skipDraw'],
  ['--skip-leaks', 'skipLeaks'],
  ['--fail-fast', 'failFast'],
  ['--dry-run', 'dryRun'],
  ['--json', 'json'],
]);

const VALUE_FLAGS = new Map([
  ['--sim', 'sim'],
  ['--build', 'build'],
]);

/** CLI 인자를 해석한다. 잘못된 인자가 있으면 `{ error }`를 돌려준다. */
export function parseArgs(argv = []) {
  const options = {
    skipFast: false,
    skipDraw: false,
    skipLeaks: false,
    failFast: false,
    dryRun: false,
    json: false,
    sim: null,
    build: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (BOOLEAN_FLAGS.has(arg)) {
      options[BOOLEAN_FLAGS.get(arg)] = true;
      continue;
    }

    const eq = arg.indexOf('=');
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    if (VALUE_FLAGS.has(flag)) {
      let value;
      if (eq !== -1) {
        value = arg.slice(eq + 1);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        value = argv[i + 1];
        i += 1;
      } else {
        return { error: `${flag} 값이 비어 있습니다.` };
      }
      const trimmed = value.trim();
      if (!trimmed) return { error: `${flag} 값이 비어 있습니다.` };
      options[VALUE_FLAGS.get(flag)] = trimmed;
      continue;
    }

    return { error: `알 수 없는 인자: ${arg}` };
  }

  if ((options.sim && !options.build) || (!options.sim && options.build)) {
    return { error: '--sim 과 --build 는 함께 지정해야 합니다.' };
  }

  return { options };
}

/** 실행할 단계 목록을 만든다. */
export function buildSteps(options) {
  const hasSim = Boolean(options.sim && options.build);
  return [
    {
      id: 'fast-commit',
      label: 'fast-commit',
      command: 'node',
      args: ['verification/check-fast-commit.mjs'],
      skip: Boolean(options.skipFast),
      skipReason: options.skipFast ? '--skip-fast 지정' : null,
    },
    {
      id: 'draw-scene',
      label: 'draw-scene',
      command: 'npm',
      args: ['run', 'check:draw-scene'],
      skip: Boolean(options.skipDraw),
      skipReason: options.skipDraw ? '--skip-draw 지정' : null,
    },
    {
      id: 'leaks',
      label: 'leaks',
      command: 'npm',
      args: ['run', 'check:leaks'],
      skip: Boolean(options.skipLeaks),
      skipReason: options.skipLeaks ? '--skip-leaks 지정' : null,
    },
    {
      id: 'sim-round',
      label: 'sim-round',
      command: 'node',
      args: hasSim ? ['ios/scripts/round.mjs', options.sim, `--build=${options.build}`] : ['ios/scripts/round.mjs'],
      skip: !hasSim,
      skipReason: hasSim ? null : '시뮬레이터 대상 미지정',
    },
  ];
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function medianOf(values) {
  const nums = values.filter(v => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function maxOf(values) {
  const nums = values.filter(v => typeof v === 'number' && Number.isFinite(v));
  return nums.length ? Math.max(...nums) : null;
}

function readJsonSafe(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function readTextSafe(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

function pickNumber(...candidates) {
  for (const candidate of candidates) {
    const num = finiteNumber(candidate);
    if (num !== null) return num;
  }
  return null;
}

function peakFromMarks(marks, key) {
  if (!Array.isArray(marks)) return null;
  return maxOf(marks.map(entry => pickNumber(entry?.peak?.[key], entry?.now?.[key])));
}

/** 회차 결과 객체들에서 선택적 물리 메모리 필드를 추출한다. */
function extractMemoryFields(runData, floorData) {
  const memCandidates = [floorData?.memory, runData?.memory].filter(v => v && typeof v === 'object');
  const fpCandidates = [floorData?.footprint, runData?.footprint].filter(v => v && typeof v === 'object');

  const webMb = pickNumber(
    floorData?.webMb,
    runData?.webMb,
    ...memCandidates.map(m => pickNumber(m.runPeak?.web, m.webMb, m.web, peakFromMarks(m.marks, 'web'))),
    ...fpCandidates.map(f => pickNumber(f.webMb, f.web)),
  );
  const gpuMb = pickNumber(
    floorData?.gpuMb,
    runData?.gpuMb,
    ...memCandidates.map(m => pickNumber(m.runPeak?.gpu, m.gpuMb, m.gpu, peakFromMarks(m.marks, 'gpu'))),
    ...fpCandidates.map(f => pickNumber(f.gpuMb, f.gpu)),
  );
  const appMb = pickNumber(
    floorData?.appMb,
    runData?.appMb,
    ...memCandidates.map(m => pickNumber(m.runPeak?.app, m.appMb, m.app, peakFromMarks(m.marks, 'app'))),
    ...fpCandidates.map(f => pickNumber(f.appMb, f.app)),
  );
  const footprint = pickNumber(
    floorData?.footprint,
    runData?.footprint,
    ...fpCandidates.map(f => pickNumber(f.peakMb, f.totalMb, f.mb, f.value)),
    ...memCandidates.map(m => pickNumber(m.runPeak?.total, m.footprintMb, m.footprint, m.peakMb)),
  );
  const steadyTotalMb = pickNumber(
    ...memCandidates.map(m => pickNumber(m.steady?.total)),
  );
  const growthMb = pickNumber(
    ...memCandidates.map(m => pickNumber(m.growth?.total)),
  );
  const memoryVerdict = memCandidates.find(m => typeof m.verdict === 'boolean')?.verdict ?? null;

  const memoryNote = typeof floorData?.memory === 'string'
    ? floorData.memory
    : typeof runData?.memory === 'string'
      ? runData.memory
      : null;

  const hasStructured = webMb !== null || gpuMb !== null || appMb !== null || footprint !== null;
  const memory = hasStructured
    ? {
      ...(webMb !== null ? { webMb } : {}),
      ...(gpuMb !== null ? { gpuMb } : {}),
      ...(appMb !== null ? { appMb } : {}),
      ...(footprint !== null ? { footprint } : {}),
      ...(steadyTotalMb !== null ? { steadyTotalMb } : {}),
      ...(growthMb !== null ? { growthMb } : {}),
      ...(memoryVerdict !== null ? { verdict: memoryVerdict } : {}),
    }
    : (memoryNote ?? null);

  return { memory, footprint, webMb, gpuMb, appMb, steadyTotalMb, growthMb, memoryVerdict, memoryNote };
}

/** 시뮬레이터 회차 폴더의 `floor-*.json`, `run.json`, `sheet.md`를 읽어 핵심 수치를 반환한다. */
export function readRoundSummary(roundDir) {
  if (!roundDir || !existsSync(roundDir)) return null;
  let files;
  try {
    if (!statSync(roundDir).isDirectory()) return null;
    files = readdirSync(roundDir);
  } catch {
    return null;
  }

  const runPath = files.includes('run.json') ? join(roundDir, 'run.json') : null;
  const floorName = files.filter(name => /^floor-.*\.json$/.test(name)).sort()[0] ?? null;
  const floorPath = floorName ? join(roundDir, floorName) : null;
  const sheetPath = files.includes('sheet.md') ? join(roundDir, 'sheet.md') : null;

  if (!runPath && !floorPath && !sheetPath) return null;

  const runData = runPath ? readJsonSafe(runPath) : null;
  const floorData = floorPath ? readJsonSafe(floorPath) : null;
  const sheetText = sheetPath ? readTextSafe(sheetPath) : null;

  const rounds = Array.isArray(floorData?.scaled?.rounds)
    ? floorData.scaled.rounds
    : Array.isArray(floorData?.direct?.rounds)
      ? floorData.direct.rounds
      : [];
  const sections = rounds.flat().filter(section => section && typeof section === 'object');

  const cpuMs = pickNumber(
    medianOf(sections.map(section => pickNumber(section.cpu, section.main))),
    floorData?.cpuMs,
  );
  const webglMs = pickNumber(
    medianOf(sections.map(section => finiteNumber(section.webgl))),
    floorData?.webglMs,
  );
  const gpuMs = pickNumber(
    medianOf(sections.map(section => finiteNumber(section.gpu))),
    floorData?.gpuMs,
  );
  const calls = pickNumber(
    maxOf(sections.map(section => finiteNumber(section.calls))),
    floorData?.calls,
  );
  const triangles = pickNumber(
    maxOf(sections.map(section => finiteNumber(section.triangles))),
    floorData?.triangles,
  );

  let fps = Array.isArray(floorData?.runs) ? medianOf(floorData.runs) : finiteNumber(floorData?.fps);
  let verdict = typeof floorData?.verdict === 'string'
    ? floorData.verdict
    : typeof floorData?.pass === 'boolean'
      ? (floorData.pass ? 'pass' : 'fail')
      : null;

  const sheetHeadline = sheetText ? sheetText.split(/\r?\n/).find(line => line.trim())?.trim() ?? null : null;
  if (sheetHeadline) {
    if (fps === null) {
      const match = /초당\s*([\d.]+)\s*장/.exec(sheetHeadline);
      if (match) fps = Number(match[1]);
    }
    if (verdict === null) {
      if (sheetHeadline.includes('불합격')) verdict = 'fail';
      else if (sheetHeadline.includes('합격')) verdict = 'pass';
    }
  }

  const { memory, footprint, webMb, gpuMb, appMb, memoryNote } = extractMemoryFields(runData, floorData);

  return {
    roundDir,
    device: floorData?.device ?? runData?.device ?? null,
    build: runData?.build ?? null,
    verdict,
    pass: typeof floorData?.pass === 'boolean' ? floorData.pass : (verdict === 'pass' ? true : verdict === 'fail' ? false : null),
    fps,
    cpuMs,
    webglMs,
    gpuMs,
    calls,
    triangles,
    memory,
    footprint,
    webMb,
    gpuMb,
    appMb,
    memoryNote,
    sheetHeadline,
    sources: [
      ...(runPath ? ['run.json'] : []),
      ...(floorName ? [floorName] : []),
      ...(sheetPath ? ['sheet.md'] : []),
    ],
  };
}

/** 회차 요약 객체를 한 줄 핵심 수치 문자열로 바꾼다. */
export function formatRoundMetrics(summary) {
  if (!summary) return '-';
  const parts = [];
  if (finiteNumber(summary.fps) !== null) parts.push(`FPS ${summary.fps.toFixed(1)}`);
  if (finiteNumber(summary.cpuMs) !== null) parts.push(`CPU ${summary.cpuMs.toFixed(1)}ms`);
  if (finiteNumber(summary.gpuMs) !== null) parts.push(`GPU ${summary.gpuMs.toFixed(1)}ms`);
  if (finiteNumber(summary.calls) !== null) parts.push(`draw ${Math.round(summary.calls)}`);
  if (finiteNumber(summary.triangles) !== null) parts.push(`tri ${Math.round(summary.triangles).toLocaleString('en-US')}`);

  const memParts = [];
  if (finiteNumber(summary.footprint) !== null) memParts.push(`fp ${Math.round(summary.footprint)}MB`);
  if (finiteNumber(summary.webMb) !== null) memParts.push(`web ${Math.round(summary.webMb)}MB`);
  if (finiteNumber(summary.gpuMb) !== null) memParts.push(`gpu ${Math.round(summary.gpuMb)}MB`);
  if (finiteNumber(summary.appMb) !== null) memParts.push(`app ${Math.round(summary.appMb)}MB`);
  if (memParts.length) parts.push(`mem ${memParts.join('/')}`);

  return parts.length ? parts.join(' · ') : (summary.sheetHeadline ?? '-');
}

function findRoundDir(output) {
  const lines = String(output ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const candidate = lines[i];
    if (existsSync(candidate) && readRoundSummary(candidate)) return candidate;
  }
  return null;
}

/** 단계 출력에서 핵심 수치를 간결하게 뽑는다. */
export function extractStepMetrics(step, stdout = '', stderr = '') {
  const combined = `${stdout}\n${stderr}`;
  if (step.id === 'draw-scene') {
    const countMatch = /조건표와 어긋난 줄\s*(\d+)개/.exec(combined);
    if (countMatch) return `어긋난 줄 ${countMatch[1]}개`;
    if (combined.includes('네 화면에 그려지는 것이 모두 조건표대로입니다.')) return '어긋난 줄 0개';
    return '-';
  }
  if (step.id === 'leaks') {
    const growingMatches = combined.match(/^.*\b느는 것:/gm) ?? [];
    const kindMatches = combined.match(/^.*\b합계가 느는 종류:/gm) ?? [];
    const totalGrowing = growingMatches.length + kindMatches.length;
    if (totalGrowing > 0) return `느는 항목 ${totalGrowing}개`;
    if (combined.includes('통과: 회차마다 느는 것이 없습니다.')) return '누수 없음';
    return '-';
  }
  if (step.id === 'sim-round') {
    const roundDir = findRoundDir(stdout);
    if (roundDir) return formatRoundMetrics(readRoundSummary(roundDir));
    return '-';
  }
  if (step.id === 'fast-commit') {
    const summaryLine = combined.split(/\r?\n/).map(line => line.trim()).filter(Boolean).at(-1);
    return summaryLine ? summaryLine.slice(0, 60) : '-';
  }
  return '-';
}

/** 밀리초를 읽기 쉬운 시간 문자열로 바꾼다. */
export function formatDuration(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '-';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function statusLabel(result) {
  if (result.status === 'SKIP') return result.skipReason ? `SKIP (${result.skipReason})` : 'SKIP';
  return result.status;
}

/** 결과 배열을 마크다운 요약 표와 최종 PASS/FAIL 줄로 만든다. */
export function formatSummaryTable(results, { dryRun = false } = {}) {
  const lines = [
    '| 항목 | 상태 | 소요 시간 | 핵심 수치 |',
    '| --- | --- | --- | --- |',
    ...results.map(result => `| ${result.label} | ${statusLabel(result)} | ${formatDuration(result.durationMs)} | ${result.metrics ?? '-'} |`),
  ];

  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;
  const skipped = results.filter(r => r.status === 'SKIP').length;

  lines.push('');
  if (dryRun) {
    lines.push(`DRY-RUN (실행 예정 ${results.filter(r => r.status === 'DRY-RUN').length}, 건너뜀 ${skipped})`);
  } else if (failed > 0) {
    lines.push(`FAIL (통과 ${passed}, 실패 ${failed}, 건너뜀 ${skipped})`);
  } else {
    lines.push(`PASS (통과 ${passed}, 건너뜀 ${skipped})`);
  }

  return lines.join('\n');
}

function defaultRunner(command, args) {
  return new Promise(resolve => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr?.on('data', chunk => { stderr += chunk.toString(); });
    child.on('error', error => {
      resolve({ exitCode: 1, stdout, stderr: `${stderr}${error.message}\n` });
    });
    child.on('close', code => {
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });
  });
}

/** 단계들을 실행하거나 dry-run 계획을 만든다. */
export async function runFinishChecks(options, { runner = defaultRunner, now = () => Date.now() } = {}) {
  const steps = buildSteps(options);
  const results = [];
  const startedAt = now();
  let stoppedEarly = false;

  for (const step of steps) {
    if (step.skip) {
      results.push({
        id: step.id,
        label: step.label,
        command: [step.command, ...step.args].join(' '),
        status: 'SKIP',
        skipReason: step.skipReason,
        durationMs: null,
        exitCode: null,
        metrics: '-',
      });
      continue;
    }

    if (options.dryRun) {
      results.push({
        id: step.id,
        label: step.label,
        command: [step.command, ...step.args].join(' '),
        status: 'DRY-RUN',
        skipReason: null,
        durationMs: null,
        exitCode: null,
        metrics: [step.command, ...step.args].join(' '),
      });
      continue;
    }

    if (stoppedEarly) {
      results.push({
        id: step.id,
        label: step.label,
        command: [step.command, ...step.args].join(' '),
        status: 'SKIP',
        skipReason: '앞 단계 실패(--fail-fast)',
        durationMs: null,
        exitCode: null,
        metrics: '-',
      });
      continue;
    }

    const stepStart = now();
    const outcome = await runner(step.command, step.args, step);
    const durationMs = Math.max(0, now() - stepStart);
    const ok = outcome.exitCode === 0;
    const roundSummary = step.id === 'sim-round'
      ? (outcome.roundSummary ?? (() => {
        const dir = findRoundDir(outcome.stdout);
        return dir ? readRoundSummary(dir) : null;
      })())
      : null;
    const metrics = roundSummary
      ? formatRoundMetrics(roundSummary)
      : (outcome.metrics ?? extractStepMetrics(step, outcome.stdout, outcome.stderr));

    results.push({
      id: step.id,
      label: step.label,
      command: [step.command, ...step.args].join(' '),
      status: ok ? 'PASS' : 'FAIL',
      skipReason: null,
      durationMs,
      exitCode: outcome.exitCode,
      metrics,
      ...(roundSummary ? { roundSummary } : {}),
    });

    if (!ok && options.failFast) stoppedEarly = true;
  }

  const failed = results.some(r => r.status === 'FAIL');
  return {
    mode: options.dryRun ? 'dry-run' : 'run',
    pass: !failed,
    exitCode: failed ? 1 : 0,
    totalMs: Math.max(0, now() - startedAt),
    steps: results,
  };
}

/** CLI 진입점. 시험에서는 runner/log 함수를 주입할 수 있다. */
export async function main(argv = process.argv.slice(2), io = {}) {
  const log = io.log ?? (text => console.log(text));
  const errorLog = io.error ?? (text => console.error(text));
  const parsed = parseArgs(argv);

  if (parsed.error) {
    errorLog(parsed.error);
    errorLog(USAGE);
    return 2;
  }

  const result = await runFinishChecks(parsed.options, io);
  if (parsed.options.json) {
    log(JSON.stringify(result, null, 2));
  } else {
    log(formatSummaryTable(result.steps, { dryRun: parsed.options.dryRun }));
  }
  return result.exitCode;
}

const isDirect = Boolean(process.argv[1]) && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  process.exit(await main());
}
